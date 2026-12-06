import { createRequire } from "node:module";
import { REPLAY_LOCK_DURATION_MS, REPLAY_QUEUE_NAME, type ReplayJobData } from "@netskope/shared";
import type { Worker } from "bullmq";
import type { Logger } from "pino";
import { executeReplay } from "../replay/execute-replay.js";
import { createReplayDeadLetterQueue, enqueueDeadLetter } from "./dead-letter.js";

const { Worker: BullWorker } = createRequire(import.meta.url)("bullmq") as typeof import("bullmq");

/** Runs confirmed replays in the worker process so a slow request cannot block the API. */
export function startReplayWorker(redisUrl: string, logger: Logger): Worker<ReplayJobData> {
  const dlq = createReplayDeadLetterQueue(redisUrl);

  const worker = new BullWorker<ReplayJobData>(
    REPLAY_QUEUE_NAME,
    async (job) => {
      if (!job.data.replayId) {
        throw new Error("Replay job is missing replayId");
      }
      await executeReplay(job.data.replayId);
    },
    {
      connection: { url: redisUrl, maxRetriesPerRequest: null },
      concurrency: 2,
      lockDuration: REPLAY_LOCK_DURATION_MS,
      stalledInterval: 30_000,
      maxStalledCount: 1,
    },
  );

  worker.on("error", (error: Error) => {
    logger.error({ err: error }, "replay queue error");
  });
  worker.on("failed", (job, error) => {
    logger.error({ err: error, replayId: job?.data.replayId }, "replay job failed");
    if (!job?.data.replayId || !error) {
      return;
    }
    const message = error.message.split("\n")[0]?.trim() || "The replay could not be completed.";
    void enqueueDeadLetter(dlq, {
      sourceQueue: "replays",
      entityId: job.data.replayId,
      failedAt: new Date().toISOString(),
      errorMessage: message.slice(0, 300),
      attemptsMade: job.attemptsMade,
      jobId: job.id,
    }).catch((dlqError: unknown) => {
      logger.warn({ err: dlqError, replayId: job.data.replayId }, "replay dead-letter enqueue failed");
    });
  });

  worker.on("closed", () => {
    void dlq.close().catch((error: unknown) => {
      logger.warn({ err: error }, "replay dead-letter queue close failed");
    });
  });

  return worker;
}
