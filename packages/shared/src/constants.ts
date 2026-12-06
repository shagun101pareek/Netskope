/**
 * Redis key published by the browser worker.
 * The API reads it to report worker liveness without giving the worker an HTTP port.
 * A missing or expired key means the worker is down.
 */
export const WORKER_HEARTBEAT_KEY = "netskope:worker:heartbeat";

/** Two missed intervals expire the key, so a dead worker is visible within about 15 seconds. */
export const WORKER_HEARTBEAT_TTL_SECONDS = 15;

export const WORKER_HEARTBEAT_INTERVAL_MS = 5_000;

/** BullMQ queue that carries a scan from the API to the browser worker. */
export const SCAN_QUEUE_NAME = "scans";

/** BullMQ queue for explicit request replays. The API enqueues; the worker sends. */
export const REPLAY_QUEUE_NAME = "replays";

/** Failed scan jobs land here after the final attempt for operator inspection. */
export const SCAN_DLQ_NAME = "scans-dlq";

/** Failed replay jobs land here after the final attempt. */
export const REPLAY_DLQ_NAME = "replays-dlq";

/**
 * BullMQ lock must outlast one capture attempt (45s wall clock) plus settle
 * and persistence. The default 30s lock stalls mid-scan and can double-run.
 */
export const SCAN_LOCK_DURATION_MS = 90_000;

/** Replay HTTP calls are capped at 15s; keep the lock above that. */
export const REPLAY_LOCK_DURATION_MS = 60_000;

/**
 * RUNNING scans older than this are abandoned. Three attempts at 45s plus
 * exponential backoff still finish well under five minutes.
 */
export const SCAN_STUCK_RUNNING_MS = 5 * 60_000;

/** PENDING scans with no worker pickup after this window are failed. */
export const SCAN_STUCK_PENDING_MS = 10 * 60_000;

/** Replays are short; abandon PENDING/RUNNING after two minutes. */
export const REPLAY_STUCK_MS = 2 * 60_000;

/** How often the reconciler looks for abandoned scans and replays. */
export const STUCK_JOB_RECONCILE_INTERVAL_MS = 60_000;

/**
 * Host allow/block decisions are re-resolved after this TTL so a DNS change
 * mid-scan (rebinding) is not trusted for the whole capture.
 */
export const HOST_DECISION_TTL_MS = 5_000;