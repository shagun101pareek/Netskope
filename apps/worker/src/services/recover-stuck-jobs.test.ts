import "@netskope/shared/load-env";
import { prisma } from "@netskope/database";
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { recoverStuckJobs } from "./recover-stuck-jobs.js";

describe("recoverStuckJobs", () => {
  const email = `stuck-jobs-${randomUUID()}@example.com`;
  let userId = "";

  afterAll(async () => {
    if (userId) {
      await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  it("fails abandoned RUNNING and PENDING scans and leaves fresh ones alone", async () => {
    const user = await prisma.user.create({
      data: { email, passwordHash: "not-used" },
    });
    userId = user.id;

    const now = new Date();
    const oldRunning = await prisma.scan.create({
      data: {
        userId,
        url: `https://example.com/old-running-${randomUUID()}`,
        status: "RUNNING",
        startedAt: new Date(now.getTime() - 10 * 60_000),
      },
    });
    const oldPending = await prisma.scan.create({
      data: {
        userId,
        url: `https://example.com/old-pending-${randomUUID()}`,
        status: "PENDING",
        createdAt: new Date(now.getTime() - 20 * 60_000),
      },
    });
    const freshRunning = await prisma.scan.create({
      data: {
        userId,
        url: `https://example.com/fresh-running-${randomUUID()}`,
        status: "RUNNING",
        startedAt: now,
      },
    });

    const result = await recoverStuckJobs(now, {
      runningMs: 5 * 60_000,
      pendingMs: 10 * 60_000,
    });

    expect(result.stuckRunningScans).toBeGreaterThanOrEqual(1);
    expect(result.stuckPendingScans).toBeGreaterThanOrEqual(1);

    await expect(prisma.scan.findUniqueOrThrow({ where: { id: oldRunning.id } })).resolves.toMatchObject({
      status: "FAILED",
      errorMessage: expect.stringMatching(/stuck RUNNING/i),
    });
    await expect(prisma.scan.findUniqueOrThrow({ where: { id: oldPending.id } })).resolves.toMatchObject({
      status: "FAILED",
      errorMessage: expect.stringMatching(/abandoned/i),
    });
    await expect(prisma.scan.findUniqueOrThrow({ where: { id: freshRunning.id } })).resolves.toMatchObject({
      status: "RUNNING",
      errorMessage: null,
    });
  });
});
