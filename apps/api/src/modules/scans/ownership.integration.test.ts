import "@netskope/shared/load-env";
import { prisma } from "@netskope/database";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../app.js";

const PASSWORD = "correct-horse-battery";

describe("scan ownership isolation", () => {
  let app: FastifyInstance;
  const ownerEmail = `owner-${randomUUID()}@example.com`;
  const strangerEmail = `stranger-${randomUUID()}@example.com`;
  let ownerId = "";
  let scanId = "";
  let ownerToken = "";
  let strangerToken = "";

  beforeAll(async () => {
    app = await buildApp();

    const owner = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: { email: ownerEmail, password: PASSWORD },
    });
    expect(owner.statusCode).toBe(201);
    const ownerSession = owner.json<{ accessToken: string; user: { id: string } }>();
    ownerToken = ownerSession.accessToken;
    ownerId = ownerSession.user.id;

    const stranger = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: { email: strangerEmail, password: PASSWORD },
    });
    expect(stranger.statusCode).toBe(201);
    strangerToken = stranger.json<{ accessToken: string }>().accessToken;

    const scan = await prisma.scan.create({
      data: {
        userId: ownerId,
        url: `https://example.com/owned-${randomUUID()}`,
        status: "COMPLETED",
        startedAt: new Date(),
        completedAt: new Date(),
        captureBodies: true,
      },
    });
    scanId = scan.id;

    await prisma.networkRequest.create({
      data: {
        scanId,
        requestId: "api-1",
        url: "https://example.com/api/users/1",
        method: "GET",
        resourceType: "Fetch",
        requestClass: "API",
        timestamp: new Date(),
        response: {
          create: {
            statusCode: 200,
            mimeType: "application/json",
            bodySize: 15,
            responseBody: '{"id":1}',
          },
        },
        timing: { create: { totalDuration: 42, ttfb: 20 } },
      },
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [ownerEmail, strangerEmail] } } });
    await app.close();
  });

  it("returns 404 to another user for intelligence and insight routes", async () => {
    const paths = [
      `/api/v1/scans/${scanId}`,
      `/api/v1/scans/${scanId}/requests`,
      `/api/v1/scans/${scanId}/analytics`,
      `/api/v1/scans/${scanId}/export?format=json`,
      `/api/v1/scans/${scanId}/endpoints`,
      `/api/v1/scans/${scanId}/schemas`,
      `/api/v1/scans/${scanId}/tests`,
      `/api/v1/scans/${scanId}/dependencies`,
      `/api/v1/scans/${scanId}/invocations?key=${encodeURIComponent("GET example.com/api/users/{id}")}`,
    ];

    for (const url of paths) {
      const owned = await app.inject({
        method: "GET",
        url,
        headers: { authorization: `Bearer ${ownerToken}` },
      });
      expect(owned.statusCode, url).toBe(200);

      const hidden = await app.inject({
        method: "GET",
        url,
        headers: { authorization: `Bearer ${strangerToken}` },
      });
      expect(hidden.statusCode, url).toBe(404);
    }
  });
});
