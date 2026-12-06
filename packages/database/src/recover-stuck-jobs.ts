import {
  REPLAY_STUCK_MS,
  SCAN_STUCK_PENDING_MS,
  SCAN_STUCK_RUNNING_MS,
  STUCK_JOB_RECONCILE_INTERVAL_MS,
} from "@netskope/shared";
import { prisma } from "./client.js";
import { ReplayStatus, ScanStatus } from "./generated/prisma/client.js";

export type StuckJobRecoveryResult = {
  stuckRunningScans: number;
  stuckPendingScans: number;
  stuckReplays: number;
};

export type StuckJobLogger = {
  warn: (obj: object, msg: string) => void;
  error: (obj: object, msg: string) => void;
};

const RUNNING_SCAN_MESSAGE =
  "Scan timed out or was abandoned. The worker recovered this stuck RUNNING job.";
const PENDING_SCAN_MESSAGE =
  "Scan was never picked up by a worker and was recovered as abandoned.";
const REPLAY_MESSAGE = "Replay timed out or was abandoned and was recovered.";

/**
 * Fails abandoned PENDING/RUNNING scans and replays so the partial unique
 * index no longer blocks a fresh scan of the same URL, and the UI does not
 * show perpetual progress.
 */
export async function recoverStuckJobs(
  now: Date = new Date(),
  limits: {
    runningMs?: number;
    pendingMs?: number;
    replayMs?: number;
  } = {},
): Promise<StuckJobRecoveryResult> {
  const runningCutoff = new Date(now.getTime() - (limits.runningMs ?? SCAN_STUCK_RUNNING_MS));
  const pendingCutoff = new Date(now.getTime() - (limits.pendingMs ?? SCAN_STUCK_PENDING_MS));
  const replayCutoff = new Date(now.getTime() - (limits.replayMs ?? REPLAY_STUCK_MS));

  const stuckRunning = await prisma.scan.updateMany({
    where: {
      status: ScanStatus.RUNNING,
      OR: [{ startedAt: { lt: runningCutoff } }, { startedAt: null, createdAt: { lt: runningCutoff } }],
    },
    data: {
      status: ScanStatus.FAILED,
      completedAt: now,
      errorMessage: RUNNING_SCAN_MESSAGE,
    },
  });

  const stuckPending = await prisma.scan.updateMany({
    where: {
      status: ScanStatus.PENDING,
      createdAt: { lt: pendingCutoff },
    },
    data: {
      status: ScanStatus.FAILED,
      completedAt: now,
      errorMessage: PENDING_SCAN_MESSAGE,
    },
  });

  const stuckReplays = await prisma.requestReplay.updateMany({
    where: {
      status: { in: [ReplayStatus.PENDING, ReplayStatus.RUNNING] },
      createdAt: { lt: replayCutoff },
    },
    data: {
      status: ReplayStatus.FAILED,
      completedAt: now,
      errorMessage: REPLAY_MESSAGE,
    },
  });

  return {
    stuckRunningScans: stuckRunning.count,
    stuckPendingScans: stuckPending.count,
    stuckReplays: stuckReplays.count,
  };
}

/** Runs recovery once immediately, then on a fixed interval until stopped. */
export function startStuckJobReconciler(logger: StuckJobLogger): () => void {
  let stopped = false;

  const run = async (): Promise<void> => {
    try {
      const result = await recoverStuckJobs();
      const total = result.stuckRunningScans + result.stuckPendingScans + result.stuckReplays;
      if (total > 0) {
        logger.warn({ ...result }, "recovered stuck scan or replay jobs");
      }
    } catch (error) {
      logger.error({ err: error }, "stuck job recovery failed");
    }
  };

  void run();
  const timer = setInterval(() => {
    if (!stopped) {
      void run();
    }
  }, STUCK_JOB_RECONCILE_INTERVAL_MS);
  timer.unref?.();

  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
