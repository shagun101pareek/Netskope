/** Payload written to the scan or replay dead-letter queue after final failure. */
export type DeadLetterJobData = {
  sourceQueue: "scans" | "replays";
  entityId: string;
  failedAt: string;
  errorMessage: string;
  attemptsMade: number;
  jobId?: string;
};
