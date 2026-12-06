/**
 * Separates the application's own API traffic from everything else a browser
 * sends during a page load: analytics beacons, assets fetched with fetch(),
 * CORS preflights, and framework navigation payloads.
 *
 * Classification runs at read time, so scans captured before this existed are
 * cleaned up too. Everything here is a heuristic over what Chrome reported; the
 * reason string says which rule matched so the UI can explain itself.
 */

export type TrafficKind = "api" | "telemetry" | "asset" | "preflight" | "framework" | "document" | "static" | "other";
export type Party = "first" | "third";

export interface TrafficInput {
  method?: string | null;
  url: string;
  resourceType: string | null;
  requestClass: string | null;
  mimeType: string | null;
}

export interface TrafficClassification {
  kind: TrafficKind;
  /** Short human reason, e.g. "Google Analytics beacon" or "image/svg+xml fetched with fetch()". */
  reason: string;
  /** Known vendor or service name when the host is recognised. */
  service: string | null;
}

interface KnownService {
  name: string;
  kind: "telemetry" | "api";
  hosts: RegExp;
  path?: RegExp;
}

/**
 * Vendors whose traffic is measurement, advertising, session recording, or
 * error reporting. Matching is on host suffix, optionally narrowed by path.
 */
const SERVICES: KnownService[] = [
  { name: "Google Analytics", kind: "telemetry", hosts: /(^|\.)(google-analytics\.com|analytics\.google\.com)$/ },
  { name: "Google Tag Manager", kind: "telemetry", hosts: /(^|\.)googletagmanager\.com$/ },
  { name: "Google Ads", kind: "telemetry", hosts: /(^|\.)(doubleclick\.net|googlesyndication\.com|googleadservices\.com|googleads\.g\.doubleclick\.net)$/ },
  { name: "Google Ads", kind: "telemetry", hosts: /(^|\.)google\.[a-z.]+$/, path: /^\/(ccm|rmkt|measurement|pagead|ads|gen_204)(\/|$)/ },
  { name: "Microsoft Clarity", kind: "telemetry", hosts: /(^|\.)clarity\.ms$/ },
  { name: "Bing Ads", kind: "telemetry", hosts: /(^|\.)bat\.bing\.com$/ },
  { name: "Meta Pixel", kind: "telemetry", hosts: /(^|\.)(facebook\.com|facebook\.net)$/, path: /^\/(tr|signals|en_US\/fbevents)/ },
  { name: "Hotjar", kind: "telemetry", hosts: /(^|\.)(hotjar\.com|hotjar\.io)$/ },
  { name: "Segment", kind: "telemetry", hosts: /(^|\.)(segment\.io|segment\.com|segmentapis\.com)$/ },
  { name: "Mixpanel", kind: "telemetry", hosts: /(^|\.)mixpanel\.com$/ },
  { name: "Amplitude", kind: "telemetry", hosts: /(^|\.)amplitude\.com$/ },
  { name: "PostHog", kind: "telemetry", hosts: /(^|\.)posthog\.com$/ },
  { name: "Heap", kind: "telemetry", hosts: /(^|\.)heapanalytics\.com$/ },
  { name: "FullStory", kind: "telemetry", hosts: /(^|\.)fullstory\.com$/ },
  { name: "LogRocket", kind: "telemetry", hosts: /(^|\.)(logrocket\.io|lr-ingest\.io|lr-in-prod\.com)$/ },
  { name: "Sentry", kind: "telemetry", hosts: /(^|\.)(sentry\.io|ingest\.sentry\.io)$/ },
  { name: "Datadog RUM", kind: "telemetry", hosts: /(^|\.)(browser-intake-[a-z0-9-]+\.com|datadoghq\.(com|eu))$/ },
  { name: "New Relic", kind: "telemetry", hosts: /(^|\.)(nr-data\.net|newrelic\.com)$/ },
  { name: "Bugsnag", kind: "telemetry", hosts: /(^|\.)bugsnag\.com$/ },
  { name: "Rollbar", kind: "telemetry", hosts: /(^|\.)rollbar\.com$/ },
  { name: "Cloudflare Insights", kind: "telemetry", hosts: /(^|\.)cloudflareinsights\.com$/ },
  { name: "Vercel Analytics", kind: "telemetry", hosts: /.*/, path: /^\/(_vercel\/(insights|speed-insights)|cdn-cgi\/rum)/ },
  { name: "LinkedIn Insight", kind: "telemetry", hosts: /(^|\.)(px\.ads\.linkedin\.com|snap\.licdn\.com)$/ },
  { name: "TikTok Pixel", kind: "telemetry", hosts: /(^|\.)analytics\.tiktok\.com$/ },
  { name: "Snap Pixel", kind: "telemetry", hosts: /(^|\.)tr\.snapchat\.com$/ },
  { name: "Reddit Pixel", kind: "telemetry", hosts: /(^|\.)(alb\.reddit\.com|pixel-config\.reddit\.com)$/ },
  { name: "Twitter Pixel", kind: "telemetry", hosts: /(^|\.)(analytics\.twitter\.com|t\.co|ads-twitter\.com)$/ },
  { name: "Plausible", kind: "telemetry", hosts: /(^|\.)plausible\.io$/ },
  { name: "Intercom", kind: "api", hosts: /(^|\.)(intercom\.io|intercomcdn\.com)$/ },
  { name: "Firebase", kind: "api", hosts: /(^|\.)(firebase\.googleapis\.com|firebaseinstallations\.googleapis\.com|firestore\.googleapis\.com|identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com|firebaseio\.com|firebaselogging-pa\.googleapis\.com)$/ },
  { name: "Supabase", kind: "api", hosts: /(^|\.)supabase\.co$/ },
  { name: "Stripe", kind: "api", hosts: /(^|\.)(stripe\.com|stripe\.network)$/ },
  { name: "Auth0", kind: "api", hosts: /(^|\.)auth0\.com$/ },
  { name: "Clerk", kind: "api", hosts: /(^|\.)clerk\.(com|dev|accounts\.dev)$/ },
  { name: "Algolia", kind: "api", hosts: /(^|\.)(algolia\.net|algolianet\.com)$/ },
  { name: "Contentful", kind: "api", hosts: /(^|\.)contentful\.com$/ },
  { name: "Sanity", kind: "api", hosts: /(^|\.)sanity\.io$/ },
  { name: "LaunchDarkly", kind: "api", hosts: /(^|\.)launchdarkly\.com$/ },
];

/**
 * Paths that are measurement or logging endpoints regardless of host. Kept to
 * unambiguous names: a first-party "/api/metrics" or "/events" stays an API.
 */
const TELEMETRY_PATH =
  /(^|\/)(collect|ptracking|beacon|pixel(\.gif)?|log_event|stats\/(qoe|atr|watchtime|playback|ads)|generate_204|csp-report)(\/|$)/i;

const ASSET_EXTENSION =
  /\.(svg|png|jpe?g|gif|webp|avif|ico|bmp|woff2?|ttf|otf|eot|css|js|mjs|map|mp4|webm|m4s|m4a|mp3|ogg|wav|ts|m3u8|mpd|wasm)$/i;
const MEDIA_STREAM_PATH = /\/(videoplayback|manifest\/|hls\/|dash\/|segment\/|chunk\/)/i;
const STATIC_TYPES = new Set(["stylesheet", "image", "media", "font", "script", "texttrack", "manifest"]);
const API_TRANSPORT = new Set(["xhr", "fetch", "eventsource", "websocket"]);

export function classifyTraffic(input: TrafficInput): TrafficClassification {
  let parsed: URL | null = null;
  try {
    parsed = new URL(input.url);
  } catch {
    parsed = null;
  }
  const host = parsed?.hostname.toLowerCase() ?? "";
  const path = parsed?.pathname ?? "";
  const resource = input.resourceType?.toLowerCase() ?? "";
  const mime = baseMime(input.mimeType);
  const method = input.method?.toUpperCase() ?? "GET";
  const service = matchService(host, path);

  if (resource === "document" || input.requestClass === "DOCUMENT") {
    return { kind: "document", reason: "Page navigation", service: null };
  }
  if (resource === "preflight" || method === "OPTIONS") {
    return { kind: "preflight", reason: "CORS preflight sent by the browser before the real call", service: service?.name ?? null };
  }
  if (service?.kind === "telemetry") {
    return { kind: "telemetry", reason: `${service.name} beacon`, service: service.name };
  }
  if (resource === "ping" || resource === "cspviolationreport") {
    return { kind: "telemetry", reason: "navigator.sendBeacon / ping", service: null };
  }
  if (TELEMETRY_PATH.test(path)) {
    return { kind: "telemetry", reason: "Logging or measurement path", service: service?.name ?? null };
  }
  if (STATIC_TYPES.has(resource) || input.requestClass === "STATIC") {
    return { kind: "static", reason: `${input.resourceType ?? "Static"} resource`, service: null };
  }
  if (isAssetMime(mime)) {
    return { kind: "asset", reason: `${mime} loaded with ${input.resourceType ?? "fetch"}`, service: null };
  }
  if (MEDIA_STREAM_PATH.test(path) || (ASSET_EXTENSION.test(path) && !isDataMime(mime))) {
    return { kind: "asset", reason: "Media or static file path", service: null };
  }
  if (isFrameworkPayload(parsed, mime, input.requestClass)) {
    return { kind: "framework", reason: "Framework navigation payload (RSC / page data)", service: null };
  }
  if (service?.kind === "api") {
    return { kind: "api", reason: `${service.name} API`, service: service.name };
  }
  if (input.requestClass === "API" || API_TRANSPORT.has(resource) || isDataMime(mime) || /\/(api|graphql|gql|rpc|trpc)(\/|$)|^\/v\d+\//i.test(path)) {
    return { kind: "api", reason: resource ? `${input.resourceType} call` : "Data response", service: null };
  }
  return { kind: "other", reason: input.resourceType ?? "Unclassified", service: null };
}

/** True when a request is an application API call worth listing as an endpoint. */
export function isApiTraffic(input: TrafficInput): boolean {
  return classifyTraffic(input).kind === "api";
}

/**
 * Approximates the registrable site of a host ("www.youtube.com" -> "youtube.com",
 * "api.example.co.uk" -> "example.co.uk") without a public-suffix list.
 */
export function siteOf(host: string): string {
  const clean = host.toLowerCase().replace(/:\d+$/, "");
  if (/^[\d.]+$/.test(clean) || clean.includes(":")) {
    return clean;
  }
  const labels = clean.split(".").filter(Boolean);
  if (labels.length <= 2) {
    return labels.join(".");
  }
  const secondLevel = labels[labels.length - 2] ?? "";
  const tld = labels[labels.length - 1] ?? "";
  const countryPair = tld.length === 2 && ["co", "com", "org", "net", "ac", "gov", "edu"].includes(secondLevel);
  return labels.slice(countryPair ? -3 : -2).join(".");
}

export function partyOf(url: string, pageUrl: string): Party {
  try {
    return siteOf(new URL(url).host) === siteOf(new URL(pageUrl).host) ? "first" : "third";
  } catch {
    return "third";
  }
}

/**
 * Names the operation inside a generic transport endpoint: a GraphQL operation,
 * a JSON-RPC method, or a gRPC-web / Connect service method.
 */
export function describeOperation(url: string, requestPayload: string | null): string | null {
  let parsed: URL | null = null;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const fromQuery = parsed.searchParams.get("operationName");
  if (fromQuery) {
    return fromQuery;
  }
  const grpc = /\/([A-Za-z0-9_.]+\.[A-Z][A-Za-z0-9_]*)\/([A-Z][A-Za-z0-9_]*)$/.exec(parsed.pathname);
  if (grpc) {
    return `${grpc[1]?.split(".").pop()}.${grpc[2]}`;
  }
  const queryText = parsed.searchParams.get("query");
  if (queryText) {
    return graphQlName(queryText);
  }
  if (!requestPayload) {
    return null;
  }
  const trimmed = requestPayload.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
    return null;
  }
  try {
    const body = JSON.parse(trimmed) as unknown;
    const first = Array.isArray(body) ? body[0] : body;
    if (!first || typeof first !== "object") {
      return null;
    }
    const record = first as Record<string, unknown>;
    if (typeof record.operationName === "string" && record.operationName) {
      return record.operationName;
    }
    if (typeof record.query === "string") {
      return graphQlName(record.query);
    }
    if (record.jsonrpc === "2.0" && typeof record.method === "string") {
      return record.method;
    }
  } catch {
    return null;
  }
  return null;
}

function graphQlName(query: string): string | null {
  const match = /\b(query|mutation|subscription)\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(query);
  if (match) {
    return `${match[1]} ${match[2]}`;
  }
  return /^\s*\{/.test(query) ? "anonymous query" : null;
}

function matchService(host: string, path: string): KnownService | null {
  for (const service of SERVICES) {
    if (service.hosts.test(host) && (!service.path || service.path.test(path))) {
      return service;
    }
  }
  return null;
}

function baseMime(mimeType: string | null): string {
  return mimeType?.split(";")[0]?.trim().toLowerCase() ?? "";
}

function isAssetMime(mime: string): boolean {
  return (
    mime.startsWith("image/") ||
    mime.startsWith("font/") ||
    mime.startsWith("audio/") ||
    mime.startsWith("video/") ||
    mime === "text/css" ||
    mime === "application/font-woff" ||
    mime === "application/vnd.apple.mpegurl" ||
    mime === "application/dash+xml" ||
    mime === "application/wasm"
  );
}

function isDataMime(mime: string): boolean {
  return (
    mime.includes("json") ||
    mime === "application/xml" ||
    mime === "text/xml" ||
    mime.endsWith("+xml") ||
    mime.includes("protobuf") ||
    mime.includes("grpc") ||
    mime === "application/x-ndjson" ||
    mime === "text/event-stream"
  );
}

function isFrameworkPayload(parsed: URL | null, mime: string, requestClass: string | null): boolean {
  if (!parsed) {
    return false;
  }
  if (mime === "text/x-component" || parsed.searchParams.has("_rsc")) {
    return true;
  }
  const path = parsed.pathname;
  if (/^\/_next\/(data|static|image)\//.test(path) || /^\/__(nextjs|vite|webpack)/.test(path) || path.endsWith(".hot-update.json")) {
    return true;
  }
  if (/^\/(_astro|_nuxt|_app\/immutable|__data\.json)/.test(path) || path.endsWith("/__data.json")) {
    return true;
  }
  // A script fetching the site root without a data response is a page prefetch or a
  // service-worker refresh, not an API.
  if (path === "/" && !isDataMime(mime)) {
    return true;
  }
  // HTML fetched by fetch()/XHR is almost always a partial page swap (Turbo, htmx, pjax).
  return mime === "text/html" && requestClass !== "API";
}
