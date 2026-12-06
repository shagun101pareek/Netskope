import "./load-env.js";
import { prisma } from "@netskope/database";
import { Redis } from "ioredis";
import pino from "pino";
import { closeBrowser } from "./browser/session.js";
import { startReplayWorker } from "./queues/replay-worker.js";
import { startScanWorker } from "./queues/scan-worker.js";
import { startHeartbeat } from "./services/heartbeat.js";
import { startStuckJobReconciler } from "./services/recover-stuck-jobs.js";

function required(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

const logger = pino({
  name: "worker",
  level: process.env.LOG_LEVEL ?? "info",
});

const redisUrl = required("REDIS_URL");
const redis = new Redis(redisUrl, {
  maxRetriesPerRequest: 1,
  connectTimeout: 5_000,
  enableOfflineQueue: false,
  retryStrategy(times: number) {
    return Math.min(times * 200, 2_000);
  },
});

redis.on("error", (error: unknown) => {
  logger.error({ err: error }, "redis connection error");
});

const stopHeartbeat = startHeartbeat(redis, logger);
const stopReconciler = startStuckJobReconciler(logger);
const scanWorker = startScanWorker(redisUrl, logger, redis);
const replayWorker = startReplayWorker(redisUrl, logger);

logger.info("browser worker started");

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, "shutting down worker");
  stopReconciler();
  await scanWorker.close();
  await replayWorker.close();
  await closeBrowser();
  await stopHeartbeat();
  redis.disconnect();
  await prisma.$disconnect();
}

process.on("SIGINT", () => {
  void shutdown("SIGINT").then(() => process.exit(0));
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM").then(() => process.exit(0));
});
