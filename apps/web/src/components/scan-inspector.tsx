"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ComparePanel, DependencyPanel, ExplorerPanel, HealthPanel, TestsPanel } from "@/components/analysis-panels";
import { RequestDrawer } from "@/components/request-drawer";
import {
  Empty,
  ErrorNote,
  Icon,
  KindBadge,
  MethodBadge,
  PartyBadge,
  PathText,
  ScanStatus,
  Skeleton,
  Stat,
  StatusCode,
  type IconName,
} from "@/components/ui";
import {
  api,
  downloadScan,
  readToken,
  type AnalyticsReport,
  type EndpointList,
  type RequestDetail,
  type RequestSummary,
  type ScanRecord,
  type TrafficKind,
} from "@/lib/client";
import { KIND_META, KIND_ORDER, formatBytes, formatMs, latencyTone, relativeTime, scanDuration, splitUrl } from "@/lib/format";

type Tab = "overview" | "endpoints" | "network" | "tests" | "compare" | "dependencies" | "analytics";

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: "overview", label: "Overview", icon: "overview" },
  { id: "endpoints", label: "Endpoints", icon: "api" },
  { id: "network", label: "Network", icon: "list" },
  { id: "tests", label: "Tests", icon: "test" },
  { id: "compare", label: "Compare", icon: "diff" },
  { id: "dependencies", label: "Dependencies", icon: "graph" },
  { id: "analytics", label: "Analytics", icon: "chart" },
];

export function ScanInspector({ scanId }: { scanId: string }) {
  const [scan, setScan] = useState<ScanRecord | null>(null);
  const [requests, setRequests] = useState<RequestSummary[] | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsReport | null>(null);
  const [endpoints, setEndpoints] = useState<EndpointList | null>(null);
  const [others, setOthers] = useState<ScanRecord[]>([]);
  const [tab, setTab] = useState<Tab>("overview");
  const [focusEndpoint, setFocusEndpoint] = useState<string | null>(null);
  const [selected, setSelected] = useState<RequestDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadData() {
    const [analyticsBody, requestBody, endpointBody] = await Promise.all([
      api<AnalyticsReport>(`/api/v1/scans/${scanId}/analytics`),
      api<{ requests: RequestSummary[] }>(`/api/v1/scans/${scanId}/requests?limit=500`),
      api<EndpointList>(`/api/v1/scans/${scanId}/endpoints`),
    ]);
    setAnalytics(analyticsBody);
    setRequests(requestBody.requests);
    setEndpoints(endpointBody);
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [scanBody, history] = await Promise.all([
        api<{ scan: ScanRecord }>(`/api/v1/scans/${scanId}`),
        api<{ scans: ScanRecord[] }>("/api/v1/scans?limit=20"),
      ]);
      if (cancelled) return;
      setScan(scanBody.scan);
      setOthers(history.scans.filter((item) => item.id !== scanId && item.status === "COMPLETED"));
      await loadData();
    }
    void load().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load the scan."));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanId]);

  useEffect(() => {
    const token = readToken();
    if (!token || !scan || scan.status === "COMPLETED" || scan.status === "FAILED") {
      return;
    }
    const controller = new AbortController();
    void readEvents(scanId, token, controller.signal, (statusValue) => {
      setScan((current) => (current ? { ...current, status: statusValue } : current));
      if (statusValue === "COMPLETED" || statusValue === "FAILED") {
        void api<{ scan: ScanRecord }>(`/api/v1/scans/${scanId}`).then((body) => setScan(body.scan));
        void loadData();
      }
    }).catch(() => undefined);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scan?.status, scanId]);

  async function openRequest(id: string) {
    const body = await api<{ request: RequestDetail }>(`/api/v1/scans/${scanId}/requests/${id}`);
    setSelected(body.request);
  }

  function openEndpoint(key: string) {
    setFocusEndpoint(key);
    setTab("endpoints");
  }

  if (!scan) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        {error ? <ErrorNote>{error}</ErrorNote> : <Skeleton className="h-24" />}
        {!error ? <Skeleton className="h-64" /> : null}
      </div>
    );
  }

  const { host, path, query } = splitUrl(scan.url);
  const duration = scanDuration(scan.startedAt, scan.completedAt);
  const capturing = scan.status === "PENDING" || scan.status === "RUNNING";
  const counts: Partial<Record<Tab, number>> = {
    endpoints: endpoints?.endpoints.length,
    network: requests?.length,
  };

  return (
    <div className="mx-auto max-w-7xl">
      <Link href="/app" className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-soft">
        <Icon name="arrow" size={12} className="rotate-180" /> All scans
      </Link>

      <header className="mt-3 flex animate-rise flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{host}</h1>
            <ScanStatus status={scan.status} />
          </div>
          <p className="mono mt-1 truncate text-sm text-muted">
            {path}
            {query}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="flex items-center gap-1.5"><Icon name="clock" size={13} /> {relativeTime(scan.createdAt)}</span>
            {duration !== null ? <span>captured in {formatMs(duration)}</span> : null}
            <span className={scan.captureBodies ? "text-signal" : ""}>{scan.captureBodies ? "bodies captured" : "headers only — bodies off"}</span>
          </p>
        </div>
        <div className="flex gap-2">
          <button className="btn" type="button" onClick={() => void downloadScan(scanId, "json")}>
            <Icon name="download" /> JSON
          </button>
          <button className="btn" type="button" onClick={() => void downloadScan(scanId, "csv")}>
            <Icon name="download" /> CSV
          </button>
        </div>
      </header>

      {scan.status === "FAILED" && scan.errorMessage ? <div className="mt-4"><ErrorNote>{scan.errorMessage}</ErrorNote></div> : null}
      {capturing ? <CaptureBanner status={scan.status} /> : null}

      <nav className="sticky top-[57px] z-10 -mx-4 mt-6 flex gap-1 overflow-x-auto border-b border-line bg-void/80 px-4 backdrop-blur sm:-mx-8 sm:px-8 lg:top-0">
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative flex shrink-0 items-center gap-2 px-3 py-3 text-sm transition-colors ${active ? "text-ink" : "text-muted hover:text-soft"}`}
            >
              <Icon name={item.icon} size={15} className={active ? "text-signal" : ""} />
              {item.label}
              {counts[item.id] !== undefined ? <span className="mono rounded-md bg-raised px-1.5 text-[10.5px] text-muted">{counts[item.id]}</span> : null}
              {active ? <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-signal shadow-[0_0_12px_var(--color-signal)]" /> : null}
            </button>
          );
        })}
      </nav>

      <div className="mt-6">
        {tab === "overview" ? (
          <Overview analytics={analytics} endpoints={endpoints} requests={requests} onOpen={(id) => void openRequest(id)} onEndpoint={openEndpoint} onTab={setTab} />
        ) : null}
        {tab === "endpoints" ? <ExplorerPanel scanId={scanId} focus={focusEndpoint} onOpen={(id) => void openRequest(id)} /> : null}
        {tab === "network" ? <NetworkPanel requests={requests} onOpen={(id) => void openRequest(id)} /> : null}
        {tab === "tests" ? <TestsPanel scanId={scanId} /> : null}
        {tab === "compare" ? <ComparePanel others={others} scanId={scanId} /> : null}
        {tab === "dependencies" ? <DependencyPanel scanId={scanId} onOpen={(id) => void openRequest(id)} /> : null}
        {tab === "analytics" ? analytics ? <HealthPanel analytics={analytics} onEndpoint={openEndpoint} /> : <Skeleton className="h-64" /> : null}
      </div>
      {error ? <div className="mt-4"><ErrorNote>{error}</ErrorNote></div> : null}
      {selected ? <RequestDrawer key={selected.id} request={selected} scanId={scanId} onClose={() => setSelected(null)} /> : null}
    </div>
  );
}

function CaptureBanner({ status }: { status: ScanRecord["status"] }) {
  return (
    <div className="panel relative mt-4 overflow-hidden px-4 py-3">
      <div className="absolute inset-x-0 bottom-0 h-px overflow-hidden">
        <span className="animate-scan absolute inset-y-0 w-1/4 bg-gradient-to-r from-transparent via-amber to-transparent" />
      </div>
      <p className="flex items-center gap-2 text-sm">
        <span className="size-2 animate-pulse-ring rounded-full bg-amber text-amber" />
        {status === "PENDING" ? "Waiting for a worker…" : "Chromium is loading the page and recording traffic…"}
        <span className="text-muted">Results appear when the capture is stored.</span>
      </p>
    </div>
  );
}

function Overview({
  analytics,
  endpoints,
  requests,
  onOpen,
  onEndpoint,
  onTab,
}: {
  analytics: AnalyticsReport | null;
  endpoints: EndpointList | null;
  requests: RequestSummary[] | null;
  onOpen: (id: string) => void;
  onEndpoint: (key: string) => void;
  onTab: (tab: Tab) => void;
}) {
  if (!analytics || !endpoints || !requests) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-24" />
        ))}
        <Skeleton className="h-56 sm:col-span-2 lg:col-span-4" />
      </div>
    );
  }
  if (analytics.requestCount === 0) {
    return (
      <div className="panel">
        <Empty title="No traffic recorded yet">Requests are written when the capture finishes. This page updates on its own.</Empty>
      </div>
    );
  }
  const noise = analytics.requestCount - analytics.apiRequestCount;
  const topNoise = analytics.traffic.filter((item) => item.kind !== "api").slice(0, 2);

  return (
    <div className="space-y-5">
      <section className="grid animate-rise gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="API endpoints"
          value={analytics.endpointCount}
          accent="var(--color-signal)"
          hint={`${analytics.apiRequestCount} calls · ${analytics.firstPartyApiCount} first-party`}
        />
        <Stat
          label="API success"
          value={analytics.successRate === null ? "—" : `${Math.round(analytics.successRate)}`}
          unit={analytics.successRate === null ? undefined : "%"}
          hint={analytics.failedApiCount ? <span className="text-rose">{analytics.failedApiCount} failed calls</span> : "no failed calls"}
          accent={analytics.failedApiCount ? "var(--color-rose)" : undefined}
        />
        <Stat label="API latency p95" value={formatMs(analytics.p95LatencyMs)} hint={`median ${formatMs(analytics.medianLatencyMs)}`} />
        <Stat
          label="Noise set aside"
          value={noise}
          hint={topNoise.length ? topNoise.map((item) => `${item.count} ${KIND_META[item.kind].label.toLowerCase()}`).join(" · ") : `of ${analytics.requestCount} requests`}
          accent="var(--color-pink)"
        />
      </section>

      <section className="panel animate-rise p-5 [animation-delay:60ms]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="panel-title">Traffic composition</p>
          <p className="text-xs text-muted">{analytics.requestCount} requests on page load</p>
        </div>
        <TrafficBar traffic={analytics.traffic} total={analytics.requestCount} />
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <section className="panel animate-rise overflow-hidden [animation-delay:120ms]">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <p className="panel-title">Top endpoints</p>
            <button className="text-xs text-signal hover:underline" type="button" onClick={() => onTab("endpoints")}>
              Explore all {endpoints.endpoints.length} →
            </button>
          </div>
          {endpoints.endpoints.length === 0 ? (
            <Empty title="No API calls on this page load">
              Everything this page requested was a document, asset, or telemetry. Pages that fetch data after load — dashboards, feeds, search — show endpoints here.
            </Empty>
          ) : (
            <ul className="divide-y divide-line">
              {endpoints.endpoints.slice(0, 7).map((item) => (
                <li key={item.key}>
                  <button type="button" onClick={() => onEndpoint(item.key)} className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-3 px-5 py-2.5 text-left transition-colors hover:bg-raised/50">
                    <MethodBadge method={item.method} />
                    <span className="min-w-0">
                      <PathText path={item.path} className="block truncate text-[13px]" />
                      <span className="flex items-center gap-2 truncate text-[11px] text-muted">
                        {item.host}
                        <PartyBadge party={item.party} service={item.service} />
                        {item.operations[0] ? <span className="mono text-violet">{item.operations[0]}{item.operations.length > 1 ? ` +${item.operations.length - 1}` : ""}</span> : null}
                      </span>
                    </span>
                    <span className="flex items-center gap-4 text-right">
                      <span className="mono text-xs text-muted">{item.calls}×</span>
                      <span className="mono w-16 text-xs" style={{ color: latencyTone(item.p95LatencyMs) }}>{formatMs(item.p95LatencyMs)}</span>
                      <StatusCode code={item.latestStatus} failure={item.failureCount ? "failed" : null} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel animate-rise overflow-hidden [animation-delay:160ms]">
          <div className="border-b border-line px-5 py-3.5">
            <p className="panel-title">Hosts contacted</p>
          </div>
          <ul className="max-h-[340px] divide-y divide-line overflow-y-auto">
            {analytics.services.map((item) => (
              <li key={item.host} className="flex items-center justify-between gap-3 px-5 py-2.5">
                <div className="min-w-0">
                  <p className="mono truncate text-[12.5px]">{item.host}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                    <span className={item.party === "first" ? "text-signal" : ""}>{item.party === "first" ? "first-party" : item.service ?? "third-party"}</span>
                    {item.kinds.slice(0, 3).map((kind) => (
                      <span key={kind} className="size-1.5 rounded-full" style={{ background: KIND_META[kind].color }} title={KIND_META[kind].label} />
                    ))}
                  </p>
                </div>
                <span className="mono shrink-0 text-xs text-muted">
                  {item.apiCount ? <span className="text-signal">{item.apiCount} api</span> : null}
                  {item.apiCount && item.count > item.apiCount ? " · " : null}
                  {item.count > item.apiCount ? `${item.count - item.apiCount} other` : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="panel animate-rise p-5 [animation-delay:200ms]">
        <Waterfall requests={requests} onOpen={onOpen} />
      </section>
    </div>
  );
}

function TrafficBar({ traffic, total }: { traffic: AnalyticsReport["traffic"]; total: number }) {
  const ordered = KIND_ORDER.map((kind) => traffic.find((item) => item.kind === kind)).filter((item): item is { kind: TrafficKind; count: number } => Boolean(item));
  return (
    <div className="mt-4">
      <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-base">
        {ordered.map((item) => (
          <span
            key={item.kind}
            className="h-full transition-all first:rounded-l-full last:rounded-r-full"
            style={{ width: `${(item.count / total) * 100}%`, background: KIND_META[item.kind].color, minWidth: 4 }}
            title={`${KIND_META[item.kind].label}: ${item.count}`}
          />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        {ordered.map((item) => (
          <div key={item.kind} className="flex items-start gap-2.5" title={KIND_META[item.kind].hint}>
            <span className="mt-1 size-2.5 shrink-0 rounded-sm" style={{ background: KIND_META[item.kind].color }} />
            <div>
              <p className="text-sm">
                <span className="mono font-semibold">{item.count}</span> <span className="text-soft">{KIND_META[item.kind].label}</span>
              </p>
              <p className="text-[11px] leading-snug text-muted">{KIND_META[item.kind].hint}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Waterfall({ requests, onOpen }: { requests: RequestSummary[]; onOpen: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const shown = useMemo(() => requests.filter((item) => all || item.kind === "api" || item.kind === "document"), [requests, all]);
  const bars = useMemo(() => layoutWaterfall(requests, shown), [requests, shown]);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="panel-title">Timeline</p>
          <p className="mt-1 text-xs text-muted">{all ? "Every request" : "Document and API calls"}, positioned on the page-load clock.</p>
        </div>
        <div className="flex gap-1">
          <button type="button" className={`chip ${!all ? "chip-on" : ""}`} onClick={() => setAll(false)}>APIs</button>
          <button type="button" className={`chip ${all ? "chip-on" : ""}`} onClick={() => setAll(true)}>All traffic</button>
        </div>
      </div>
      <div className="mt-4 max-h-[460px] space-y-1 overflow-y-auto pr-1">
        {bars.map((bar) => (
          <button key={bar.id} className="group grid w-full grid-cols-[minmax(0,220px)_1fr_64px] items-center gap-3 rounded-md px-1 py-0.5 text-left hover:bg-raised/60" type="button" onClick={() => onOpen(bar.id)}>
            <span className="flex min-w-0 items-center gap-2">
              <span className="mono w-10 shrink-0 text-[10px] font-bold" style={{ color: bar.methodColor }}>{bar.method}</span>
              <span className="mono truncate text-[11.5px] text-soft group-hover:text-ink">{bar.label}</span>
            </span>
            <span className="relative h-2.5 rounded-full bg-base">
              <span className="absolute top-0 h-2.5 rounded-full" style={{ left: `${bar.left}%`, width: `${bar.width}%`, background: bar.color, boxShadow: `0 0 10px -2px ${bar.color}` }} />
            </span>
            <span className="mono text-right text-[11px]" style={{ color: latencyTone(bar.duration) }}>{formatMs(bar.duration)}</span>
          </button>
        ))}
        {bars.length === 0 ? <p className="py-6 text-center text-sm text-muted">No API calls to place on the timeline.</p> : null}
      </div>
    </>
  );
}

function NetworkPanel({ requests, onOpen }: { requests: RequestSummary[] | null; onOpen: (id: string) => void }) {
  const [kinds, setKinds] = useState<Set<TrafficKind>>(new Set(["api"]));
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState<"time" | "duration" | "size">("time");

  if (!requests) return <Skeleton className="h-80" />;

  const counts = new Map<TrafficKind, number>();
  for (const request of requests) counts.set(request.kind, (counts.get(request.kind) ?? 0) + 1);
  const start = requests.length ? Math.min(...requests.map((item) => Date.parse(item.timestamp))) : 0;

  const rows = requests
    .filter((item) => kinds.size === 0 || kinds.has(item.kind))
    .filter((item) => !search || item.url.toLowerCase().includes(search.toLowerCase()) || (item.operation ?? "").toLowerCase().includes(search.toLowerCase()))
    .filter((item) => !method || item.method === method)
    .filter((item) => {
      if (!status) return true;
      if (status === "failed") return item.failureReason !== null || (item.statusCode ?? 0) >= 400;
      const base = Number(status[0]) * 100;
      return item.statusCode !== null && item.statusCode >= base && item.statusCode < base + 100;
    })
    .sort((a, b) =>
      sort === "duration" ? (b.totalDuration ?? -1) - (a.totalDuration ?? -1) : sort === "size" ? (b.bodySize ?? -1) - (a.bodySize ?? -1) : Date.parse(a.timestamp) - Date.parse(b.timestamp),
    );

  function toggle(kind: TrafficKind) {
    setKinds((current) => {
      const next = new Set(current);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className={`chip ${kinds.size === 0 ? "chip-on" : ""}`} onClick={() => setKinds(new Set())}>
          All <span className="mono">{requests.length}</span>
        </button>
        {KIND_ORDER.filter((kind) => counts.get(kind)).map((kind) => (
          <button key={kind} type="button" className={`chip ${kinds.has(kind) ? "chip-on" : ""}`} onClick={() => toggle(kind)} title={KIND_META[kind].hint}>
            <span className="size-1.5 rounded-full" style={{ background: KIND_META[kind].color }} />
            {KIND_META[kind].label} <span className="mono">{counts.get(kind)}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
        <div className="flex items-center gap-2 rounded-lg border border-line bg-base px-3">
          <Icon name="search" size={14} className="text-faint" />
          <input className="w-full bg-transparent py-2 text-sm outline-none placeholder:text-faint" placeholder="Filter by URL or operation" value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        <select className="field w-auto" value={method} onChange={(event) => setMethod(event.target.value)}>
          <option value="">Any method</option>
          {["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"].map((item) => <option key={item}>{item}</option>)}
        </select>
        <select className="field w-auto" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Any status</option>
          <option value="2xx">2xx</option>
          <option value="3xx">3xx</option>
          <option value="4xx">4xx</option>
          <option value="5xx">5xx</option>
          <option value="failed">Failed</option>
        </select>
        <select className="field w-auto" value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}>
          <option value="time">Sort: start time</option>
          <option value="duration">Sort: slowest</option>
          <option value="size">Sort: largest</option>
        </select>
      </div>

      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-[11px] tracking-wider text-muted uppercase">
                <th className="px-4 py-2.5 font-medium">Method</th>
                <th className="px-2 py-2.5 font-medium">Endpoint</th>
                <th className="px-2 py-2.5 font-medium">Status</th>
                <th className="px-2 py-2.5 font-medium">Kind</th>
                <th className="px-2 py-2.5 text-right font-medium">Start</th>
                <th className="px-2 py-2.5 text-right font-medium">Size</th>
                <th className="px-4 py-2.5 text-right font-medium">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {rows.map((request) => {
                const parts = splitUrl(request.url);
                return (
                  <tr key={request.id} className="cursor-pointer transition-colors hover:bg-raised/50" onClick={() => onOpen(request.id)}>
                    <td className="px-4 py-2"><MethodBadge method={request.method} /></td>
                    <td className="max-w-[420px] px-2 py-2">
                      <PathText path={request.pathTemplate} className="block truncate text-[12.5px]" />
                      <span className="flex items-center gap-2 truncate text-[11px] text-muted">
                        {parts.host}
                        {request.operation ? <span className="mono text-violet">{request.operation}</span> : null}
                        {request.service ? <PartyBadge party={request.party} service={request.service} /> : null}
                      </span>
                    </td>
                    <td className="px-2 py-2"><StatusCode code={request.statusCode} failure={request.failureReason} /></td>
                    <td className="px-2 py-2"><KindBadge kind={request.kind} title={request.kindReason} /></td>
                    <td className="mono px-2 py-2 text-right text-xs text-muted">+{formatMs(Date.parse(request.timestamp) - start)}</td>
                    <td className="mono px-2 py-2 text-right text-xs text-soft">{formatBytes(request.bodySize)}</td>
                    <td className="mono px-4 py-2 text-right text-xs" style={{ color: latencyTone(request.totalDuration) }}>{formatMs(request.totalDuration)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {rows.length === 0 ? (
          <Empty title="Nothing matches" icon={<Icon name="filter" />}>
            {kinds.size === 1 && kinds.has("api") ? "This page made no API calls. Select other kinds above to see the rest of the traffic." : "Loosen a filter to see more requests."}
          </Empty>
        ) : null}
      </div>
      <p className="text-xs text-muted">
        Showing {rows.length} of {requests.length}. Kinds are assigned from Chrome&apos;s resource type, content type, host and path — hover a badge to see why.
      </p>
    </div>
  );
}

function layoutWaterfall(all: RequestSummary[], shown: RequestSummary[]) {
  if (shown.length === 0) return [];
  const start = Math.min(...all.map((request) => Date.parse(request.timestamp)));
  const end = Math.max(...all.map((request) => Date.parse(request.timestamp) + (request.totalDuration ?? 0)));
  const span = Math.max(end - start, 1);
  return shown.slice(0, 200).map((request) => {
    const offset = Date.parse(request.timestamp) - start;
    const duration = request.totalDuration ?? 0;
    const failed = request.failureReason !== null || (request.statusCode ?? 0) >= 400;
    return {
      id: request.id,
      method: request.method,
      methodColor: KIND_META[request.kind].color,
      label: request.operation ?? `${splitUrl(request.url).host}${request.pathTemplate}`,
      left: (offset / span) * 100,
      width: Math.max((duration / span) * 100, 0.6),
      duration: request.totalDuration,
      color: failed ? "var(--color-rose)" : (request.totalDuration ?? 0) >= 1000 ? "var(--color-amber)" : KIND_META[request.kind].color,
    };
  });
}

async function readEvents(
  scanId: string,
  token: string,
  signal: AbortSignal,
  onStatus: (status: ScanRecord["status"]) => void,
): Promise<void> {
  const response = await fetch(new URL(`/api/v1/scans/${scanId}/events`, process.env.API_URL), {
    headers: { authorization: `Bearer ${token}` },
    credentials: "include",
    signal,
  });
  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (!signal.aborted) {
    const chunk = await reader.read();
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      const line = part.split("\n").find((item) => item.startsWith("data: "));
      if (!line) continue;
      const event = JSON.parse(line.slice(6)) as { status?: ScanRecord["status"] };
      if (event.status) onStatus(event.status);
    }
  }
}
