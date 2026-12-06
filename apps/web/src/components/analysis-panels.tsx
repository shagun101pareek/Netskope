"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AnalyticsChart } from "@/components/analytics-chart";
import {
  Empty,
  ErrorNote,
  Icon,
  MethodBadge,
  PartyBadge,
  PathText,
  Skeleton,
  Stat,
  StatusCode,
} from "@/components/ui";
import {
  api,
  type AnalyticsReport,
  type DependencyEdge,
  type DependencyNode,
  type EndpointChange,
  type EndpointList,
  type EndpointSummary,
  type GeneratedTest,
  type InferredNode,
  type InferredSchema,
  type InvocationSummary,
} from "@/lib/client";
import { KIND_META, METHOD_COLOR, formatBytes, formatMs, latencyTone, splitUrl, statusTone } from "@/lib/format";

/* ───────────────────────────── Endpoints ───────────────────────────── */

type SchemaEntry = { key: string; request: InferredSchema; response: InferredSchema };

export function ExplorerPanel({ scanId, focus, onOpen }: { scanId: string; focus: string | null; onOpen: (id: string) => void }) {
  const [list, setList] = useState<EndpointList | null>(null);
  const [schemas, setSchemas] = useState<SchemaEntry[]>([]);
  const [selected, setSelected] = useState<string | null>(focus);
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState("");
  const [party, setParty] = useState<"" | "first" | "third">("");
  const [failedOnly, setFailedOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api<EndpointList>(`/api/v1/scans/${scanId}/endpoints`), api<{ schemas: SchemaEntry[] }>(`/api/v1/scans/${scanId}/schemas`)])
      .then(([body, schemaBody]) => {
        if (cancelled) return;
        setList(body);
        setSchemas(schemaBody.schemas);
        setSelected((current) => current ?? body.endpoints[0]?.key ?? null);
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load endpoints."));
    return () => {
      cancelled = true;
    };
  }, [scanId]);

  if (!list) {
    return error ? <ErrorNote>{error}</ErrorNote> : <Skeleton className="h-96" />;
  }

  const methods = [...new Set(list.endpoints.map((item) => item.method))];
  const rows = list.endpoints.filter(
    (item) =>
      (!search || `${item.host}${item.path} ${item.operations.join(" ")}`.toLowerCase().includes(search.toLowerCase())) &&
      (!method || item.method === method) &&
      (!party || item.party === party) &&
      (!failedOnly || item.failureCount > 0),
  );
  const current = list.endpoints.find((item) => item.key === selected) ?? null;

  return (
    <div className="space-y-4">
      <div className="panel flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
        <span className="flex items-center gap-2">
          <span className="grid size-6 place-items-center rounded-md bg-signal/15 text-signal"><Icon name="filter" size={13} /></span>
          <span>
            <span className="mono font-semibold">{list.endpoints.length}</span> endpoints from <span className="mono font-semibold">{list.apiRequests}</span> API calls
          </span>
        </span>
        {list.setAside.length ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span>set aside:</span>
            {list.setAside.map((item) => (
              <span key={item.kind} className="flex items-center gap-1.5" title={KIND_META[item.kind].hint}>
                <span className="size-1.5 rounded-full" style={{ background: KIND_META[item.kind].color }} />
                {item.count} {KIND_META[item.kind].label.toLowerCase()}
              </span>
            ))}
          </span>
        ) : null}
      </div>

      {list.endpoints.length === 0 ? (
        <div className="panel">
          <Empty title="No API endpoints on this page load">
            Netskope found {list.totalRequests} requests, none of which were application API calls. Try a page that loads data after render, such as a dashboard, feed or search page.
          </Empty>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(320px,400px)_1fr]">
          <aside className="panel flex max-h-[calc(100vh-180px)] flex-col overflow-hidden lg:sticky lg:top-16">
            <div className="space-y-2 border-b border-line p-3">
              <div className="flex items-center gap-2 rounded-lg border border-line bg-base px-2.5">
                <Icon name="search" size={14} className="text-faint" />
                <input className="w-full bg-transparent py-1.5 text-sm outline-none placeholder:text-faint" placeholder="Search path or operation" value={search} onChange={(event) => setSearch(event.target.value)} />
              </div>
              <div className="flex flex-wrap gap-1">
                <button type="button" className={`chip ${!method ? "chip-on" : ""}`} onClick={() => setMethod("")}>All</button>
                {methods.map((item) => (
                  <button key={item} type="button" className={`chip mono ${method === item ? "chip-on" : ""}`} onClick={() => setMethod(method === item ? "" : item)}>
                    {item}
                  </button>
                ))}
                <span className="mx-1 w-px bg-line" />
                <button type="button" className={`chip ${party === "first" ? "chip-on" : ""}`} onClick={() => setParty(party === "first" ? "" : "first")}>1st-party</button>
                <button type="button" className={`chip ${party === "third" ? "chip-on" : ""}`} onClick={() => setParty(party === "third" ? "" : "third")}>3rd-party</button>
                <button type="button" className={`chip ${failedOnly ? "chip-on" : ""}`} onClick={() => setFailedOnly(!failedOnly)}>Errors</button>
              </div>
            </div>
            <ul className="flex-1 overflow-y-auto">
              {rows.map((item) => {
                const active = item.key === selected;
                return (
                  <li key={item.key}>
                    <button
                      type="button"
                      onClick={() => setSelected(item.key)}
                      className={`relative w-full border-b border-line/60 px-3 py-2.5 text-left transition-colors ${active ? "bg-raised" : "hover:bg-raised/50"}`}
                    >
                      {active ? <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-signal" /> : null}
                      <span className="flex items-center gap-2">
                        <MethodBadge method={item.method} className="min-w-[3.1rem]" />
                        <PathText path={item.path} className="min-w-0 flex-1 truncate text-[12.5px]" />
                      </span>
                      <span className="mt-1 flex items-center justify-between gap-2 pl-[3.6rem] text-[11px] text-muted">
                        <span className="truncate">{item.service ?? item.host}</span>
                        <span className="mono flex shrink-0 items-center gap-3">
                          <span>{item.calls}×</span>
                          <span style={{ color: latencyTone(item.p95LatencyMs) }}>{formatMs(item.p95LatencyMs)}</span>
                          <span style={{ color: statusTone(item.latestStatus, item.failureCount > 0) }}>{item.latestStatus ?? "ERR"}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
              {rows.length === 0 ? <li className="px-4 py-8 text-center text-sm text-muted">No endpoints match.</li> : null}
            </ul>
          </aside>

          {current ? (
            <EndpointDetail key={current.key} scanId={scanId} endpoint={current} schema={schemas.find((item) => item.key === current.key)} onOpen={onOpen} />
          ) : (
            <div className="panel"><Empty title="Select an endpoint" /></div>
          )}
        </div>
      )}
    </div>
  );
}

function EndpointDetail({ scanId, endpoint, schema, onOpen }: { scanId: string; endpoint: EndpointSummary; schema?: SchemaEntry; onOpen: (id: string) => void }) {
  const [invocations, setInvocations] = useState<InvocationSummary[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void api<{ invocations: InvocationSummary[] }>(`/api/v1/scans/${scanId}/invocations?key=${encodeURIComponent(endpoint.key)}`).then((body) => {
      if (!cancelled) setInvocations(body.invocations);
    });
    return () => {
      cancelled = true;
    };
  }, [scanId, endpoint.key]);

  const successRate = endpoint.calls ? Math.round((endpoint.successCount / endpoint.calls) * 100) : null;
  const methodColor = METHOD_COLOR[endpoint.method] ?? "var(--color-soft)";

  return (
    <div className="min-w-0 animate-rise space-y-4">
      <section className="panel relative overflow-hidden p-5">
        <span className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${methodColor}, transparent)` }} />
        <div className="flex flex-wrap items-center gap-3">
          <MethodBadge method={endpoint.method} />
          <PathText path={endpoint.path} className="text-lg font-medium" />
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="mono">{endpoint.host}</span>
          <PartyBadge party={endpoint.party} service={endpoint.service} />
          {endpoint.contentType ? <span className="mono rounded-md border border-line px-1.5 py-px">{endpoint.contentType}</span> : null}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-5">
          <Metric label="Calls" value={String(endpoint.calls)} />
          <Metric label="Success" value={successRate === null ? "—" : `${successRate}%`} color={successRate !== null && successRate < 100 ? "var(--color-rose)" : undefined} />
          <Metric label="Avg" value={formatMs(endpoint.averageLatencyMs)} color={latencyTone(endpoint.averageLatencyMs)} />
          <Metric label="p95" value={formatMs(endpoint.p95LatencyMs)} color={latencyTone(endpoint.p95LatencyMs)} />
          <Metric label="Avg size" value={formatBytes(endpoint.averageResponseBytes)} />
        </div>

        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <Facet label="Status codes seen">
            {endpoint.statuses.length ? endpoint.statuses.map((code) => <StatusPill key={code} code={code} />) : <span className="text-xs text-muted">none — {endpoint.failureCount} transport failure(s)</span>}
          </Facet>
          <Facet label="Query parameters">
            {endpoint.queryKeys.length ? endpoint.queryKeys.map((key) => <Token key={key}>{key}</Token>) : <span className="text-xs text-muted">none</span>}
          </Facet>
          {endpoint.operations.length ? (
            <Facet label="Operations" wide>
              {endpoint.operations.map((op) => (
                <Token key={op} tone="var(--color-violet)">{op}</Token>
              ))}
            </Facet>
          ) : null}
        </dl>
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <FieldsCard title="Request body" schema={schema?.request} hasBody={endpoint.hasRequestBody} method={endpoint.method} />
        <FieldsCard title="Response body" schema={schema?.response} hasBody={endpoint.hasResponseBody} method={endpoint.method} />
      </div>

      <section className="panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <p className="panel-title">Calls</p>
          <p className="text-[11px] text-muted">Captured exchanges — click one for headers, bodies and timing</p>
        </div>
        {invocations === null ? (
          <div className="space-y-2 p-4"><Skeleton className="h-9" /><Skeleton className="h-9" /></div>
        ) : (
          <ul className="divide-y divide-line/70">
            {invocations.map((call, index) => {
              const query = splitUrl(call.url).query;
              return (
                <li key={call.id}>
                  <button type="button" onClick={() => onOpen(call.id)} className="grid w-full grid-cols-[28px_64px_1fr_auto_auto] items-center gap-3 px-5 py-2 text-left transition-colors hover:bg-raised/50">
                    <span className="mono text-[11px] text-faint">#{index + 1}</span>
                    <StatusCode code={call.statusCode} failure={call.failureReason} />
                    <span className="mono truncate text-[11.5px] text-muted">{call.failureReason ?? (query ? decodeSafe(query) : splitUrl(call.url).path)}</span>
                    <span className="mono text-xs text-soft">{formatBytes(call.bodySize)}</span>
                    <span className="mono w-16 text-right text-xs" style={{ color: latencyTone(call.totalDuration) }}>{formatMs(call.totalDuration)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function FieldsCard({ title, schema, hasBody, method }: { title: string; schema?: InferredSchema; hasBody: boolean; method: string }) {
  const rows = useMemo(() => (schema?.node ? flatten(schema.node, "") : []), [schema]);
  const isRequest = title.startsWith("Request");
  return (
    <section className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <p className="panel-title">{title}</p>
        {schema?.sampleCount ? <span className="mono text-[11px] text-muted">{schema.sampleCount} sample{schema.sampleCount === 1 ? "" : "s"}</span> : null}
      </div>
      {rows.length ? (
        <div className="max-h-80 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[10.5px] tracking-wider text-faint uppercase">
                <th className="px-5 py-2 font-medium">Field</th>
                <th className="px-2 py-2 font-medium">Type</th>
                <th className="px-2 py-2 font-medium">Seen</th>
                <th className="px-5 py-2 font-medium">Example</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/50">
              {rows.map((row) => (
                <tr key={row.path}>
                  <td className="mono px-5 py-1.5 text-soft" style={{ paddingLeft: `${20 + row.depth * 12}px` }}>
                    {row.name}
                  </td>
                  <td className="mono px-2 py-1.5" style={{ color: typeColor(row.types[0]) }}>
                    {row.types.join(" | ")}
                    {row.nullable && !row.types.includes("null") ? <span className="text-faint">?</span> : null}
                  </td>
                  <td className="mono px-2 py-1.5 text-muted">{row.presence === 1 ? "always" : `${Math.round(row.presence * 100)}%`}</td>
                  <td className="mono max-w-[180px] truncate px-5 py-1.5 text-muted" title={row.example ?? undefined}>{row.example ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-5 py-6 text-sm text-muted">
          {isRequest && (method === "GET" || method === "HEAD")
            ? "GET requests carry no body. Inputs are in the query parameters above."
            : hasBody
              ? "A body was captured but it is not JSON, so no fields were inferred."
              : isRequest
                ? "No request body was sent or it was not JSON."
                : "No response body stored. Start a scan with “Capture response bodies” on to infer the response fields."}
        </p>
      )}
      {rows.length && schema ? <p className="border-t border-line px-5 py-2 text-[11px] text-faint">{schema.note}</p> : null}
    </section>
  );
}

type FlatField = { path: string; name: string; depth: number; types: string[]; presence: number; nullable: boolean; example: string | null };

function flatten(node: InferredNode, path: string, depth = 0, out: FlatField[] = []): FlatField[] {
  if (out.length > 150) return out;
  if (node.properties) {
    for (const [key, child] of Object.entries(node.properties)) {
      const childPath = path ? `${path}.${key}` : key;
      out.push({ path: childPath, name: key, depth, types: child.types, presence: child.presence, nullable: child.nullable, example: child.example });
      flatten(child, childPath, depth + 1, out);
    }
  }
  if (node.items) {
    const childPath = `${path}[]`;
    if (node.items.properties) {
      flatten(node.items, childPath, depth, out);
    } else if (path === "") {
      out.push({ path: childPath, name: "[]", depth, types: node.items.types, presence: 1, nullable: node.items.nullable, example: node.items.example });
    }
  }
  return out;
}

function typeColor(type: string | undefined): string {
  switch (type) {
    case "string": return "var(--color-lime)";
    case "number": return "var(--color-amber)";
    case "boolean": return "var(--color-violet)";
    case "object": return "var(--color-sky)";
    case "array": return "var(--color-signal)";
    default: return "var(--color-muted)";
  }
}

function Metric({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="bg-panel px-4 py-3">
      <p className="text-[10.5px] tracking-wider text-muted uppercase">{label}</p>
      <p className="mono mt-1 text-base font-semibold" style={color ? { color } : undefined}>{value}</p>
    </div>
  );
}

function Facet({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <dt className="text-[10.5px] tracking-wider text-muted uppercase">{label}</dt>
      <dd className="mt-1.5 flex flex-wrap gap-1.5">{children}</dd>
    </div>
  );
}

function Token({ children, tone = "var(--color-soft)" }: { children: ReactNode; tone?: string }) {
  return (
    <span className="mono rounded-md border px-1.5 py-0.5 text-[11.5px]" style={{ color: tone, borderColor: `color-mix(in oklab, ${tone} 25%, transparent)`, background: `color-mix(in oklab, ${tone} 7%, transparent)` }}>
      {children}
    </span>
  );
}

function StatusPill({ code }: { code: number }) {
  return <Token tone={statusTone(code)}>{code}</Token>;
}

function decodeSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/* ───────────────────────────── Tests ───────────────────────────── */

export function TestsPanel({ scanId }: { scanId: string }) {
  const [tests, setTests] = useState<GeneratedTest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ranAt, setRanAt] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | GeneratedTest["status"]>("all");
  const [running, setRunning] = useState(false);

  async function load() {
    const body = await api<{ tests: GeneratedTest[] }>(`/api/v1/scans/${scanId}/tests`);
    setTests(body.tests);
  }

  useEffect(() => {
    let cancelled = false;
    api<{ tests: GeneratedTest[] }>(`/api/v1/scans/${scanId}/tests`)
      .then((body) => {
        if (!cancelled) setTests(body.tests);
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load tests."));
    return () => {
      cancelled = true;
    };
  }, [scanId]);

  async function run() {
    setRunning(true);
    try {
      const body = await api<{ tests: GeneratedTest[]; ranAt: string }>(`/api/v1/scans/${scanId}/tests/run`, { method: "POST" });
      setTests(body.tests);
      setRanAt(body.ranAt);
    } finally {
      setRunning(false);
    }
  }

  async function toggle(test: GeneratedTest) {
    await api(`/api/v1/scans/${scanId}/tests/${test.key}`, {
      method: "PATCH",
      body: JSON.stringify({ enabled: test.status === "skipped" }),
    });
    await load();
  }

  function download() {
    const blob = new Blob([JSON.stringify({ tests, observedBehavior: true }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tests-${scanId}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!tests) {
    return error ? <ErrorNote>{error}</ErrorNote> : <Skeleton className="h-80" />;
  }

  const tally = { passed: 0, failed: 0, skipped: 0, error: 0 };
  for (const test of tests) tally[test.status] += 1;
  const groups = new Map<string, GeneratedTest[]>();
  for (const test of tests.filter((item) => filter === "all" || item.status === filter)) {
    const list = groups.get(test.endpoint) ?? [];
    list.push(test);
    groups.set(test.endpoint, list);
  }
  const total = tests.length || 1;

  return (
    <div className="space-y-4">
      <section className="panel p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="panel-title">Observed-behaviour checks</p>
            <p className="mt-1 max-w-xl text-sm text-muted">
              Generated from the captured API calls: status, content type, field presence, latency budget and reliability. They describe what happened — not the intended contract.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button className="btn-primary" type="button" disabled={running} onClick={() => void run()}>
              <Icon name="play" size={14} /> {running ? "Running…" : "Re-run"}
            </button>
            <button className="btn" type="button" onClick={download}><Icon name="download" /> Export</button>
          </div>
        </div>
        <div className="mt-5 flex h-2 overflow-hidden rounded-full bg-base">
          <span style={{ width: `${(tally.passed / total) * 100}%` }} className="bg-signal" />
          <span style={{ width: `${(tally.failed / total) * 100}%` }} className="bg-rose" />
          <span style={{ width: `${(tally.skipped / total) * 100}%` }} className="bg-faint" />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {(["all", "passed", "failed", "skipped"] as const).map((item) => (
            <button key={item} type="button" className={`chip ${filter === item ? "chip-on" : ""}`} onClick={() => setFilter(item)}>
              {item === "all" ? "All" : item[0]!.toUpperCase() + item.slice(1)}
              <span className="mono">{item === "all" ? tests.length : tally[item]}</span>
            </button>
          ))}
          {ranAt ? <span className="ml-auto text-xs text-muted">ran {new Date(ranAt).toLocaleTimeString()}</span> : null}
        </div>
      </section>

      {tests.length === 0 ? (
        <div className="panel"><Empty title="No API calls to test">Tests are generated per endpoint once the page makes API calls.</Empty></div>
      ) : null}

      {[...groups.entries()].map(([endpoint, list]) => {
        const [method, ...rest] = endpoint.split(" ");
        const target = rest.join(" ");
        const slash = target.indexOf("/");
        return (
          <section key={endpoint} className="panel overflow-hidden">
            <header className="flex items-center gap-3 border-b border-line px-5 py-3">
              <MethodBadge method={method ?? "GET"} />
              <PathText path={slash >= 0 ? target.slice(slash) : target} className="min-w-0 truncate text-sm" />
              <span className="mono ml-auto shrink-0 text-[11px] text-muted">{slash > 0 ? target.slice(0, slash) : ""}</span>
            </header>
            <ul className="divide-y divide-line/60">
              {list.map((test) => (
                <li key={test.key} className="grid grid-cols-[20px_1fr_auto] items-start gap-3 px-5 py-2.5">
                  <TestGlyph status={test.status} />
                  <div className="min-w-0">
                    <p className="text-sm">
                      {describeAssertion(test)}
                      <span className="ml-2 rounded bg-raised px-1.5 py-px text-[10px] tracking-wide text-muted uppercase">{test.category}</span>
                    </p>
                    <p className="mono mt-0.5 text-[11.5px] text-muted">
                      expected <span className="text-soft">{test.expected}</span> · actual{" "}
                      <span style={{ color: test.status === "failed" ? "var(--color-rose)" : "var(--color-soft)" }}>{test.actual}</span>
                    </p>
                    {test.failureReason ? <p className="mt-0.5 text-xs text-rose/90">{test.failureReason}</p> : null}
                  </div>
                  <button className="text-xs text-muted hover:text-soft" type="button" onClick={() => void toggle(test)}>
                    {test.status === "skipped" ? "Enable" : "Disable"}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function describeAssertion(test: GeneratedTest): string {
  switch (test.assertion.kind) {
    case "statusEquals":
      return test.status === "skipped" && test.expected === "n/a" ? test.name : `Returns HTTP ${test.expected}`;
    case "contentTypeIncludes":
      return "Responds with JSON";
    case "fieldPresent":
      return `Response includes ${test.assertion.path ?? test.expected}`;
    case "maxDuration":
      return `Responds within ${test.expected}`;
    case "noServerError":
      return "No server errors (5xx)";
    case "noTransportFailure":
      return "Completes without a network failure";
    case "schemaChange":
      return "Response shape unchanged";
    default:
      return test.name;
  }
}

function TestGlyph({ status }: { status: GeneratedTest["status"] }) {
  const map = {
    passed: { color: "var(--color-signal)", icon: "check" as const },
    failed: { color: "var(--color-rose)", icon: "close" as const },
    skipped: { color: "var(--color-faint)", icon: "eyeOff" as const },
    error: { color: "var(--color-amber)", icon: "alert" as const },
  }[status];
  return (
    <span className="mt-0.5 grid size-5 place-items-center rounded-full" style={{ color: map.color, background: `color-mix(in oklab, ${map.color} 14%, transparent)` }}>
      <Icon name={map.icon} size={11} />
    </span>
  );
}

/* ───────────────────────────── Compare ───────────────────────────── */

type CompareResult = {
  left: { id: string; url: string; requestCount: number; failedCount: number; averageLatencyMs: number | null };
  right: { id: string; url: string; requestCount: number; failedCount: number; averageLatencyMs: number | null };
  onlyLeft: string[];
  onlyRight: string[];
  slowerOnRight: { key: string; delta: number; leftMs: number; rightMs: number }[];
  endpointChanges: EndpointChange[];
  regressions: { name: string; failureReason: string | null }[];
};

export function ComparePanel({ scanId, others }: { scanId: string; others: { id: string; url: string; createdAt?: string }[] }) {
  const [compareId, setCompareId] = useState("");
  const [result, setResult] = useState<CompareResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run() {
    if (!compareId) return;
    setPending(true);
    setError(null);
    try {
      setResult(await api<CompareResult>(`/api/v1/scans/compare?left=${compareId}&right=${scanId}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Compare failed.");
    } finally {
      setPending(false);
    }
  }

  const changes = result?.endpointChanges ?? [];
  const added = changes.filter((item) => item.change === "added");
  const removed = changes.filter((item) => item.change === "removed");
  const changed = changes.filter((item) => item.change === "changed");

  return (
    <div className="space-y-4">
      <section className="panel p-5">
        <p className="panel-title">Diff against a baseline</p>
        <p className="mt-1 text-sm text-muted">Pick an earlier completed scan. Endpoints are matched by template, so /users/12 and /users/98 line up.</p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <select className="field sm:max-w-md" value={compareId} onChange={(event) => setCompareId(event.target.value)}>
            <option value="">Choose a baseline scan…</option>
            {others.map((item) => (
              <option key={item.id} value={item.id}>
                {item.url}
                {item.createdAt ? ` — ${new Date(item.createdAt).toLocaleString()}` : ""}
              </option>
            ))}
          </select>
          <button className="btn-primary" type="button" disabled={!compareId || pending} onClick={() => void run()}>
            <Icon name="diff" /> {pending ? "Comparing…" : "Compare"}
          </button>
        </div>
        {others.length === 0 ? <p className="mt-3 text-xs text-muted">No other completed scans yet. Scan the same page again later to diff it.</p> : null}
      </section>
      {error ? <ErrorNote>{error}</ErrorNote> : null}

      {result ? (
        <>
          <section className="grid gap-3 sm:grid-cols-4">
            <Stat label="Added" value={added.length} accent="var(--color-signal)" hint="endpoints new in this scan" />
            <Stat label="Removed" value={removed.length} accent={removed.length ? "var(--color-rose)" : undefined} hint="no longer called" />
            <Stat label="Changed" value={changed.length} accent={changed.length ? "var(--color-amber)" : undefined} hint="status, latency or fields" />
            <Stat label="Avg latency" value={formatMs(result.right.averageLatencyMs)} hint={`was ${formatMs(result.left.averageLatencyMs)}`} />
          </section>

          {changes.length === 0 ? (
            <div className="panel"><Empty title="No API differences" icon={<Icon name="check" />}>Both scans called the same endpoints with the same observed shape.</Empty></div>
          ) : (
            <section className="panel divide-y divide-line overflow-hidden">
              {[...removed, ...changed, ...added].map((change) => (
                <ChangeRow key={`${change.change}-${change.key}`} change={change} />
              ))}
            </section>
          )}

          {result.slowerOnRight.length ? (
            <section className="panel overflow-hidden">
              <p className="panel-title border-b border-line px-5 py-3">Slower than baseline</p>
              <ul className="divide-y divide-line/60">
                {result.slowerOnRight.slice(0, 8).map((item) => (
                  <li key={item.key} className="flex items-center justify-between gap-3 px-5 py-2">
                    <span className="mono truncate text-xs text-soft">{item.key}</span>
                    <span className="mono shrink-0 text-xs">
                      <span className="text-muted">{formatMs(item.leftMs)} → </span>
                      <span className="text-amber">{formatMs(item.rightMs)}</span>
                      <span className="ml-2 text-rose">+{formatMs(item.delta)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function ChangeRow({ change }: { change: EndpointChange }) {
  const tone = change.change === "added" ? "var(--color-signal)" : change.change === "removed" ? "var(--color-rose)" : "var(--color-amber)";
  const symbol = change.change === "added" ? "+" : change.change === "removed" ? "−" : "~";
  return (
    <article className="grid grid-cols-[28px_1fr] gap-3 px-5 py-3">
      <span className="mono grid size-6 place-items-center rounded-md text-sm font-bold" style={{ color: tone, background: `color-mix(in oklab, ${tone} 13%, transparent)` }}>{symbol}</span>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <MethodBadge method={change.method} />
          <PathText path={change.path} className="truncate text-sm" />
        </div>
        {change.change === "changed" ? (
          <div className="mono mt-2 grid gap-1 text-[11.5px] sm:grid-cols-2">
            <Snapshot title="baseline" snapshot={change.left} />
            <Snapshot title="this scan" snapshot={change.right} />
          </div>
        ) : null}
        {change.notes.length ? (
          <ul className="mt-1.5 space-y-0.5 text-xs text-muted">
            {change.notes.map((note) => <li key={note}>· {note}</li>)}
          </ul>
        ) : null}
      </div>
    </article>
  );
}

function Snapshot({ title, snapshot }: { title: string; snapshot: EndpointChange["left"] }) {
  if (!snapshot) return <p className="text-muted">{title}: not observed</p>;
  return (
    <p className="text-muted">
      {title}: <span style={{ color: statusTone(snapshot.status) }}>{snapshot.status ?? "—"}</span> · {formatMs(snapshot.latencyMs)} · {snapshot.fields.length} fields
    </p>
  );
}

/* ───────────────────────────── Dependencies ───────────────────────────── */

export function DependencyPanel({ scanId, onOpen }: { scanId: string; onOpen: (id: string) => void }) {
  const [nodes, setNodes] = useState<DependencyNode[] | null>(null);
  const [edges, setEdges] = useState<DependencyEdge[]>([]);
  const [linkedOnly, setLinkedOnly] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api<{ nodes: DependencyNode[]; edges: DependencyEdge[] }>(`/api/v1/scans/${scanId}/dependencies`)
      .then((body) => {
        setNodes(body.nodes);
        setEdges(body.edges);
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load the graph."));
  }, [scanId]);

  if (!nodes) return error ? <ErrorNote>{error}</ErrorNote> : <Skeleton className="h-80" />;

  const children = new Map<string, DependencyEdge[]>();
  const targets = new Set(edges.map((edge) => edge.to));
  const sources = new Set(edges.map((edge) => edge.from));
  for (const edge of edges) {
    const list = children.get(edge.from) ?? [];
    list.push(edge);
    children.set(edge.from, list);
  }
  const roots = nodes.filter((node) => !targets.has(node.id) && (!linkedOnly || sources.has(node.id))).slice(0, 60);
  const byId = new Map(nodes.map((node) => [node.id, node]));

  return (
    <div className="space-y-4">
      <section className="panel flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <p className="text-sm text-muted">
          <span className="mono text-ink">{edges.length}</span> links across <span className="mono text-ink">{nodes.length}</span> requests — which script or request triggered which call.
        </p>
        <div className="flex gap-1">
          <button type="button" className={`chip ${linkedOnly ? "chip-on" : ""}`} onClick={() => setLinkedOnly(true)}>Chains only</button>
          <button type="button" className={`chip ${!linkedOnly ? "chip-on" : ""}`} onClick={() => setLinkedOnly(false)}>Include independent</button>
        </div>
      </section>
      <section className="panel max-h-[640px] overflow-auto p-4">
        {roots.map((node) => (
          <GraphNode key={node.id} depth={0} edges={children} node={node} byId={byId} onOpen={onOpen} />
        ))}
        {roots.length === 0 ? <Empty title="No initiator chains recorded">Chrome did not attribute any request to a parent script or request on this load.</Empty> : null}
      </section>
      <p className="text-xs text-muted">A link is drawn only when Chrome recorded a parent request, or a script URL in the call stack that was itself requested.</p>
    </div>
  );
}

function GraphNode({
  node,
  edges,
  byId,
  depth,
  onOpen,
}: {
  node: DependencyNode;
  edges: Map<string, DependencyEdge[]>;
  byId: Map<string, DependencyNode>;
  depth: number;
  onOpen: (id: string) => void;
}) {
  if (depth > 6) return null;
  const kids = edges.get(node.id) ?? [];
  const [method, ...rest] = node.label.split(" ");
  const label = rest.join(" ") || node.label;
  return (
    <div className={depth ? "relative ml-5 border-l border-line-strong/70 pl-4" : "mb-2"}>
      {depth ? <span className="absolute top-3.5 left-0 h-px w-3 bg-line-strong/70" /> : null}
      <button type="button" onClick={() => onOpen(node.id)} className="group my-0.5 flex w-full items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-raised/60">
        <span className="mono w-11 shrink-0 text-[10px] font-bold" style={{ color: METHOD_COLOR[method ?? ""] ?? "var(--color-muted)" }}>{method}</span>
        <span className="mono min-w-0 flex-1 truncate text-[12px] text-soft group-hover:text-ink">{label}</span>
        <span className="mono shrink-0 text-[11px]" style={{ color: statusTone(node.statusCode) }}>{node.statusCode ?? "—"}</span>
        <span className="mono w-14 shrink-0 text-right text-[11px]" style={{ color: latencyTone(node.totalDuration) }}>{formatMs(node.totalDuration)}</span>
        {kids.length ? <span className="mono shrink-0 rounded bg-raised px-1 text-[10px] text-muted">{kids.length}↳</span> : null}
      </button>
      {kids.map((edge) => {
        const child = byId.get(edge.to);
        return child ? <GraphNode key={`${edge.from}-${edge.to}`} depth={depth + 1} edges={edges} node={child} byId={byId} onOpen={onOpen} /> : null;
      })}
    </div>
  );
}

/* ───────────────────────────── Analytics ───────────────────────────── */

export function HealthPanel({ analytics, onEndpoint }: { analytics: AnalyticsReport; onEndpoint: (key: string) => void }) {
  const maxSlow = Math.max(...analytics.slowestEndpoints.map((item) => item.totalDuration), 1);
  const maxCalls = Math.max(...analytics.frequentEndpoints.map((item) => item.count), 1);
  return (
    <div className="space-y-5">
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="API calls" value={analytics.apiRequestCount} hint={`of ${analytics.requestCount} requests`} accent="var(--color-signal)" />
        <Stat label="Median" value={formatMs(analytics.medianLatencyMs)} hint="API calls" />
        <Stat label="p95" value={formatMs(analytics.p95LatencyMs)} hint="API calls" />
        <Stat label="p99" value={analytics.p99LatencyMs === null ? "—" : formatMs(analytics.p99LatencyMs)} hint={analytics.p99LatencyMs === null ? "needs 20+ samples" : "API calls"} />
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <RankCard title="Slowest API endpoints" empty="No timed API calls.">
          {analytics.slowestEndpoints.map((item) => (
            <RankRow key={item.key} label={item.key} value={formatMs(item.totalDuration)} ratio={item.totalDuration / maxSlow} color={latencyTone(item.totalDuration)} onClick={() => onEndpoint(item.key)} />
          ))}
        </RankCard>
        <RankCard title="Most called" empty="No API calls.">
          {analytics.frequentEndpoints.map((item) => (
            <RankRow key={item.key} label={item.key} value={`${item.count}×`} ratio={item.count / maxCalls} color="var(--color-signal)" onClick={() => onEndpoint(item.key)} />
          ))}
        </RankCard>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard title="Latency — all requests" data={analytics.distribution.filter((item) => item.label !== "unknown" || item.count > 0)} color="var(--color-signal)" />
        <ChartCard title="Status codes — all requests" data={analytics.statusDistribution} colors={["var(--color-signal)", "var(--color-sky)", "var(--color-amber)", "var(--color-rose)", "var(--color-faint)"]} />
        <ChartCard title="Requests over time" data={analytics.requestsOverTime} color="var(--color-violet)" />
        <ChartCard
          title="Traffic by kind"
          data={analytics.traffic.map((item) => ({ label: KIND_META[item.kind].label, count: item.count }))}
          colors={analytics.traffic.map((item) => KIND_META[item.kind].color)}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <RankCard title="Largest responses" empty="No response sizes reported.">
          {analytics.largestResponses.map((item) => {
            const parts = splitUrl(item.url);
            return <RankRow key={item.url} label={`${item.method} ${parts.host}${parts.path}`} value={formatBytes(item.bodySize)} ratio={item.bodySize / Math.max(analytics.largestResponses[0]?.bodySize ?? 1, 1)} color="var(--color-sky)" />;
          })}
        </RankCard>
        <RankCard title="Third-party hosts" empty="No third-party hosts on this page.">
          {analytics.services
            .filter((item) => item.party === "third")
            .slice(0, 8)
            .map((item) => (
              <div key={item.host} className="flex items-center justify-between gap-3 px-5 py-2">
                <span className="min-w-0">
                  <span className="mono block truncate text-xs text-soft">{item.host}</span>
                  {item.service ? <span className="text-[11px] text-muted">{item.service}</span> : null}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {item.kinds.map((kind) => <span key={kind} className="size-1.5 rounded-full" style={{ background: KIND_META[kind].color }} title={KIND_META[kind].label} />)}
                  <span className="mono text-xs text-muted">{item.count}</span>
                </span>
              </div>
            ))}
        </RankCard>
      </div>

      {analytics.duplicates.length ? (
        <RankCard title="Duplicate requests (same method + URL)" empty="">
          {analytics.duplicates.slice(0, 8).map((item) => {
            const parts = splitUrl(item.url);
            return <RankRow key={`${item.method}${item.url}`} label={`${item.method} ${parts.host}${parts.path}`} value={`${item.count}×`} ratio={item.count / (analytics.duplicates[0]?.count ?? 1)} color="var(--color-amber)" />;
          })}
        </RankCard>
      ) : null}
    </div>
  );
}

function RankCard({ title, empty, children }: { title: string; empty: string; children: ReactNode }) {
  const hasChildren = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <section className="panel overflow-hidden">
      <p className="panel-title border-b border-line px-5 py-3">{title}</p>
      {hasChildren ? <div className="divide-y divide-line/60 py-1">{children}</div> : <p className="px-5 py-6 text-sm text-muted">{empty}</p>}
    </section>
  );
}

function RankRow({ label, value, ratio, color, onClick }: { label: string; value: string; ratio: number; color: string; onClick?: () => void }) {
  const [method, ...rest] = label.split(" ");
  const content = (
    <>
      <span className="relative z-10 flex min-w-0 items-center gap-2">
        <span className="mono w-11 shrink-0 text-[10px] font-bold" style={{ color: METHOD_COLOR[method ?? ""] ?? "var(--color-muted)" }}>{method}</span>
        <span className="mono truncate text-xs text-soft">{rest.join(" ")}</span>
      </span>
      <span className="mono relative z-10 shrink-0 text-xs" style={{ color }}>{value}</span>
      <span className="absolute inset-y-1 left-0 rounded-r-md opacity-[0.09]" style={{ width: `${Math.max(ratio * 100, 2)}%`, background: color }} />
    </>
  );
  const className = "relative flex w-full items-center justify-between gap-3 px-5 py-2 text-left";
  return onClick ? (
    <button type="button" className={`${className} hover:bg-raised/50`} onClick={onClick}>{content}</button>
  ) : (
    <div className={className}>{content}</div>
  );
}

function ChartCard({ title, data, color, colors }: { title: string; data: { label: string; count: number }[]; color?: string; colors?: string[] }) {
  return (
    <section className="panel p-5">
      <p className="panel-title">{title}</p>
      {data.length === 0 || data.every((item) => item.count === 0) ? (
        <p className="mt-4 text-sm text-muted">Not enough samples.</p>
      ) : (
        <AnalyticsChart distribution={data} color={color} colors={colors} />
      )}
    </section>
  );
}
