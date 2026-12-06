import { HOST_DECISION_TTL_MS } from "@netskope/shared";
import { UrlPolicyError, assertSafeScanDestination } from "@netskope/shared/url-policy";

export type RequestDecision = "allow" | "skip" | "block";

const SKIPPED_PROTOCOLS = new Set(["data:", "blob:", "about:"]);

type CachedHostDecision = {
  decision: RequestDecision;
  expiresAt: number;
  addresses: string[];
};

/**
 * Allows a request to continue, ignores non-network URLs, or blocks it.
 * Blocked requests are aborted before Chromium connects.
 */
export async function classifyRequest(rawUrl: string): Promise<RequestDecision> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return "block";
  }

  if (SKIPPED_PROTOCOLS.has(url.protocol)) {
    return "skip";
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return "block";
  }

  try {
    await assertSafeScanDestination(rawUrl);
    return "allow";
  } catch (error) {
    if (error instanceof UrlPolicyError) {
      return "block";
    }
    throw error;
  }
}

/**
 * Remembers host decisions briefly so a busy page does not hammer DNS on every
 * asset. Decisions expire after {@link HOST_DECISION_TTL_MS} and are resolved
 * again, which closes the long-lived DNS TOCTOU window that existed when a
 * host stayed allowed for the entire scan. A redirect to a different host is
 * always resolved separately.
 */
export function createRequestClassifier(
  ttlMs: number = HOST_DECISION_TTL_MS,
  now: () => number = Date.now,
): (rawUrl: string) => Promise<RequestDecision> {
  const decisions = new Map<string, CachedHostDecision>();

  return async (rawUrl: string) => {
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      return "block";
    }

    if (SKIPPED_PROTOCOLS.has(url.protocol)) {
      return "skip";
    }

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return "block";
    }

    const key = cacheKey(rawUrl);
    const cached = key ? decisions.get(key) : undefined;
    if (cached && cached.expiresAt > now()) {
      return cached.decision;
    }

    try {
      const destination = await assertSafeScanDestination(rawUrl);
      if (key) {
        decisions.set(key, {
          decision: "allow",
          expiresAt: now() + ttlMs,
          addresses: destination.addresses,
        });
      }
      return "allow";
    } catch (error) {
      if (error instanceof UrlPolicyError) {
        if (key) {
          decisions.set(key, { decision: "block", expiresAt: now() + ttlMs, addresses: [] });
        }
        return "block";
      }
      throw error;
    }
  };
}

function cacheKey(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl);
    if (url.username !== "" || url.password !== "") {
      return null;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
}
