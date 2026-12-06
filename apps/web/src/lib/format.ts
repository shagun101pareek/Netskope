import type { TrafficKind } from "@/lib/client";

export function formatMs(value: number | null | undefined, empty = "—"): string {
  if (value === null || value === undefined || Number.isNaN(value)) return empty;
  if (value >= 10_000) return `${(value / 1000).toFixed(1)} s`;
  if (value >= 1000) return `${(value / 1000).toFixed(2)} s`;
  if (value >= 100) return `${Math.round(value)} ms`;
  return `${value.toFixed(value < 10 ? 1 : 0)} ms`;
}

export function formatBytes(value: number | null | undefined, empty = "—"): string {
  if (value === null || value === undefined) return empty;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(value < 10 * 1024 ? 1 : 0)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const diff = Date.now() - Date.parse(iso);
  const seconds = Math.round(diff / 1000);
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function scanDuration(startedAt: string | null, completedAt: string | null): number | null {
  if (!startedAt || !completedAt) return null;
  return Date.parse(completedAt) - Date.parse(startedAt);
}

export function splitUrl(url: string): { host: string; path: string; query: string } {
  try {
    const parsed = new URL(url);
    return { host: parsed.host, path: parsed.pathname, query: parsed.search };
  } catch {
    return { host: "", path: url, query: "" };
  }
}

export function hostOf(url: string): string {
  return splitUrl(url).host;
}

export const KIND_META: Record<TrafficKind, { label: string; color: string; hint: string }> = {
  api: { label: "API", color: "var(--color-signal)", hint: "Calls to an application or service API" },
  telemetry: { label: "Telemetry", color: "var(--color-pink)", hint: "Analytics, ads, session recording and error beacons" },
  asset: { label: "Asset", color: "var(--color-sky)", hint: "Images, icons, fonts or media loaded with fetch()" },
  preflight: { label: "Preflight", color: "var(--color-faint)", hint: "CORS OPTIONS requests the browser sends on its own" },
  framework: { label: "Framework", color: "var(--color-violet)", hint: "RSC / page-data payloads from the front-end framework" },
  document: { label: "Document", color: "var(--color-amber)", hint: "Page navigations" },
  static: { label: "Static", color: "#5b7088", hint: "Scripts, stylesheets, images and fonts" },
  other: { label: "Other", color: "#3d4756", hint: "Anything that did not match a rule" },
};

export const KIND_ORDER: TrafficKind[] = ["api", "document", "framework", "static", "asset", "telemetry", "preflight", "other"];

export const METHOD_COLOR: Record<string, string> = {
  GET: "var(--color-signal)",
  POST: "var(--color-amber)",
  PUT: "var(--color-sky)",
  PATCH: "var(--color-violet)",
  DELETE: "var(--color-rose)",
  OPTIONS: "var(--color-faint)",
  HEAD: "var(--color-muted)",
};

export function statusTone(status: number | null | undefined, failed?: boolean): string {
  if (failed && (status === null || status === undefined)) return "var(--color-rose)";
  if (status === null || status === undefined) return "var(--color-faint)";
  if (status >= 500) return "var(--color-rose)";
  if (status >= 400) return "var(--color-amber)";
  if (status >= 300) return "var(--color-sky)";
  return "var(--color-signal)";
}

export function latencyTone(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "var(--color-faint)";
  if (ms >= 1000) return "var(--color-rose)";
  if (ms >= 300) return "var(--color-amber)";
  return "var(--color-soft)";
}

/**
 * Headers that matter when working on an API. Browser fingerprinting, fetch
 * metadata, HTTP/2 pseudo headers and page-level security policy are hidden
 * by default and available behind "show all".
 */
const NOISE_HEADERS = [
  /^:/,
  /^sec-/,
  /^user-agent$/,
  /^accept-language$/,
  /^accept-encoding$/,
  /^priority$/,
  /^device-memory$/,
  /^dpr$/,
  /^viewport-width$/,
  /^upgrade-insecure-requests$/,
  /^pragma$/,
  /^referer$/,
  /^connection$/,
  /^keep-alive$/,
  /^date$/,
  /^alt-svc$/,
  /^accept-ch$/,
  /^accept-ranges$/,
  /^report-to$/,
  /^reporting-endpoints$/,
  /^nel$/,
  /^content-security-policy/,
  /^permissions-policy$/,
  /^document-policy$/,
  /^origin-trial$/,
  /^p3p$/,
  /^x-xss-protection$/,
  /^x-frame-options$/,
  /^x-content-type-options$/,
  /^strict-transport-security$/,
  /^cross-origin-/,
  /^connection-allowlist/,
  /^timing-allow-origin$/,
  /^expires$/,
  /^server-timing$/,
];

export function isNoiseHeader(name: string): boolean {
  const lower = name.toLowerCase();
  return NOISE_HEADERS.some((pattern) => pattern.test(lower));
}

export function toCurl(input: {
  method: string;
  url: string;
  headers: Record<string, string> | null;
  body: string | null;
}): string {
  const parts = [`curl ${shellQuote(input.url)}`];
  if (input.method !== "GET") parts.push(`-X ${input.method}`);
  for (const [name, value] of Object.entries(input.headers ?? {})) {
    if (name.startsWith(":") || isNoiseHeader(name) || value === "[redacted]") continue;
    if (["cookie", "authorization", "content-length", "host"].includes(name.toLowerCase())) continue;
    parts.push(`-H ${shellQuote(`${name}: ${value}`)}`);
  }
  if (input.body) parts.push(`--data-raw ${shellQuote(input.body)}`);
  return parts.join(" \\\n  ");
}

export function toFetch(input: { method: string; url: string; headers: Record<string, string> | null; body: string | null }): string {
  const headers = Object.fromEntries(
    Object.entries(input.headers ?? {}).filter(
      ([name, value]) =>
        !name.startsWith(":") &&
        !isNoiseHeader(name) &&
        value !== "[redacted]" &&
        !["cookie", "authorization", "content-length", "host"].includes(name.toLowerCase()),
    ),
  );
  const init: Record<string, unknown> = { method: input.method };
  if (Object.keys(headers).length) init.headers = headers;
  if (input.body) init.body = input.body;
  return `await fetch(${JSON.stringify(input.url)}, ${JSON.stringify(init, null, 2)});`;
}

function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}
