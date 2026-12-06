import { createRequire } from "node:module";
import { REPLAY_DLQ_NAME, SCAN_DLQ_NAME, type DeadLetterJobData } from "@netskope/shared";
import type { Queue } from "bullmq";

const { Queue: BullQueue } = createRequire(import.meta.url)("bullmq") as typeof import("bullmq");

export function createScanDeadLetterQueue(redisUrl: string): Queue<DeadLetterJobData> {
  return new BullQueue<DeadLetterJobData>(SCAN_DLQ_NAME, {
    connection: {
      url: redisUrl,
      maxRetriesPerRequest: null,
    },
    defaultJobOptions: {
      attempts: 1,
      removeOnComplete: false,
      removeOnFail: false,
    },
  });
}

export function createReplayDeadLetterQueue(redisUrl: string): Queue<DeadLetterJobData> {
  return new BullQueue<DeadLetterJobData>(REPLAY_DLQ_NAME, {
    connection: {
      url: redisUrl,
      maxRetriesPerRequest: null,
    },
    defaultJobOptions: {
      attempts: 1,
      removeOnComplete: false,
      removeOnFail: false,
    },
  });
}

export async function enqueueDeadLetter(
  dlq: Queue<DeadLetterJobData>,
  payload: DeadLetterJobData,
): Promise<void> {
  await dlq.add("dead-letter", payload, {
    jobId: `dlq-${payload.sourceQueue}-${payload.entityId}-${payload.failedAt}`,
  });
}
