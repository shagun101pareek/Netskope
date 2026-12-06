"use client";

import { useEffect, useState, type ReactNode } from "react";
import { JsonTree } from "@/components/json-tree";
import { CopyButton, Icon, KindBadge, MethodBadge, PartyBadge, PathText, StatusCode } from "@/components/ui";
import { api, type RequestDetail } from "@/lib/client";
import { formatBytes, formatMs, isNoiseHeader, latencyTone, splitUrl, toCurl, toFetch } from "@/lib/format";

type DetailTab = "overview" | "request" | "response" | "timing" | "initiator" | "replay";

export function RequestDrawer({ scanId, request, onClose }: { scanId: string; request: RequestDetail; onClose: () => void }) {
  const [tab, setTab] = useState<DetailTab>("overview");

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const parts = splitUrl(request.url);
  const tabs: { id: DetailTab; label: string; badge?: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "request", label: "Request", badge: request.queryParams?.length ? String(request.queryParams.length) : undefined },
    { id: "response", label: "Response" },
    { id: "timing", label: "Timing" },
    { id: "initiator", label: "Initiator" },
    { id: "replay", label: "Replay" },
  ];

  return (
    <div className="fixed inset-0 z-40">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-void/70 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-2xl animate-rise flex-col border-l border-line-strong bg-base shadow-[-30px_0_60px_-20px_rgb(0_0_0/0.7)]">
        <header className="border-b border-line px-5 pt-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <MethodBadge method={request.method} />
                <StatusCode code={request.statusCode} failure={request.failureReason} />
                {request.statusText ? <span className="text-xs text-muted">{request.statusText}</span> : null}
                <KindBadge kind={request.kind} title={request.kindReason} />
                <PartyBadge party={request.party} service={request.service} />
              </div>
              <PathText path={parts.path} className="mt-2 block text-base font-medium" />
              <p className="mono mt-0.5 truncate text-xs text-muted">{parts.host}</p>
            </div>
            <button type="button" onClick={onClose} className="btn px-2" aria-label="Close drawer">
              <Icon name="close" />
            </button>
          </div>
          <nav className="mt-4 -mb-px flex gap-1 overflow-x-auto">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-sm ${tab === item.id ? "text-ink" : "text-muted hover:text-soft"}`}
              >
                {item.label}
                {item.badge ? <span className="mono rounded bg-raised px-1 text-[10px] text-muted">{item.badge}</span> : null}
                {tab === item.id ? <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-signal" /> : null}
              </button>
            ))}
          </nav>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-5 text-sm">
          {tab === "overview" ? <Overview request={request} /> : null}
          {tab === "request" ? <RequestTab request={request} /> : null}
          {tab === "response" ? <ResponseTab request={request} /> : null}
          {tab === "timing" ? <Timing request={request} /> : null}
          {tab === "initiator" ? <Initiator request={request} /> : null}
          {tab === "replay" ? <ReplayForm scanId={scanId} request={request} /> : null}
        </div>
      </aside>
    </div>
  );
}

function Overview({ request }: { request: RequestDetail }) {
  const contentType = request.mimeType ?? request.responseHeaders?.["content-type"] ?? null;
  const facts: [string, ReactNode][] = [
    ["Status", request.statusCode === null ? <span className="text-rose">{request.failureReason ?? "no response"}</span> : `${request.statusCode}${request.statusText ? ` ${request.statusText}` : ""}`],
    ["Duration", <span key="d" style={{ color: latencyTone(request.totalDuration) }}>{formatMs(request.totalDuration, "not measured")}</span>],
    ["Response size", formatBytes(request.bodySize, "not reported")],
    ["Request size", formatBytes(request.requestSize, "—")],
    ["Content type", contentType ?? "—"],
    ["Server", request.remoteAddress ?? "—"],
  ];
  if (request.operation) facts.splice(0, 0, ["Operation", <span key="op" className="text-violet">{request.operation}</span>]);
  const snippetInput = { method: request.method, url: request.url, headers: request.requestHeaders, body: request.requestPayload };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line">
        {facts.map(([label, value]) => (
          <div key={label} className="bg-panel px-4 py-3">
            <p className="text-[10.5px] tracking-wider text-muted uppercase">{label}</p>
            <p className="mono mt-1 text-[13px] break-all">{value}</p>
          </div>
        ))}
      </div>

      <Section title="URL" action={<CopyButton text={request.url} />}>
        <p className="mono rounded-lg border border-line bg-panel px-3 py-2 text-xs break-all text-soft">{request.url}</p>
      </Section>

      <Section title="Classification">
        <p className="text-sm text-muted">{request.kindReason}{request.service ? ` · ${request.service}` : ""}</p>
      </Section>

      <Section
        title="Reproduce"
        action={
          <div className="flex gap-1.5">
            <CopyButton text={toCurl(snippetInput)} label="cURL" />
            <CopyButton text={toFetch(snippetInput)} label="fetch" />
          </div>
        }
      >
        <pre className="mono max-h-48 overflow-auto rounded-lg border border-line bg-panel px-3 py-2.5 text-[11.5px] leading-relaxed whitespace-pre-wrap text-soft">{toCurl(snippetInput)}</pre>
        <p className="mt-1.5 text-[11px] text-faint">Cookies, authorization and redacted values are left out. Add your own credentials to run it.</p>
      </Section>
    </div>
  );
}

function RequestTab({ request }: { request: RequestDetail }) {
  return (
    <div className="space-y-6">
      <Section title="Query parameters">
        {request.queryParams?.length ? (
          <KeyValueTable rows={request.queryParams.map((param) => [param.name, param.value])} />
        ) : (
          <p className="text-sm text-muted">No query string.</p>
        )}
      </Section>
      <Section title="Body">
        <BodyView text={request.requestPayload} truncated={request.requestPayloadTruncated} omitted={request.requestBodyOmittedReason ?? (request.method === "GET" ? "GET requests carry no body." : null)} />
      </Section>
      <Headers title="Headers" headers={request.requestHeaders} />
    </div>
  );
}

function ResponseTab({ request }: { request: RequestDetail }) {
  return (
    <div className="space-y-6">
      <Section title="Body">
        <BodyView text={request.responseBody} truncated={request.bodyTruncated} omitted={request.bodyOmittedReason} mime={request.mimeType} />
      </Section>
      <Headers title="Headers" headers={request.responseHeaders} />
      {request.redirectChain?.length ? (
        <Section title="Redirects">
          <ol className="space-y-1">
            {request.redirectChain.map((hop, index) => (
              <li key={`${hop.url}-${index}`} className="mono flex gap-2 text-xs">
                <StatusCode code={hop.statusCode} />
                <span className="break-all text-muted">{hop.url}</span>
              </li>
            ))}
          </ol>
        </Section>
      ) : null}
    </div>
  );
}

function Headers({ title, headers }: { title: string; headers: Record<string, string> | null }) {
  const [all, setAll] = useState(false);
  const entries = Object.entries(headers ?? {}).sort(([a], [b]) => a.localeCompare(b));
  const relevant = entries.filter(([name]) => !isNoiseHeader(name));
  const shown = all ? entries : relevant;
  const hidden = entries.length - relevant.length;
  return (
    <Section
      title={title}
      action={
        hidden > 0 ? (
          <button type="button" className="text-xs text-muted hover:text-soft" onClick={() => setAll(!all)}>
            {all ? "Hide browser headers" : `Show all ${entries.length}`}
          </button>
        ) : null
      }
    >
      {entries.length === 0 ? (
        <p className="text-sm text-muted">No headers stored.</p>
      ) : (
        <>
          <KeyValueTable rows={shown} highlight={(name) => /^x-|^authorization$|^cookie$|^set-cookie$/i.test(name)} />
          {!all && hidden > 0 ? <p className="mt-1.5 text-[11px] text-faint">{hidden} browser and security-policy headers hidden.</p> : null}
        </>
      )}
    </Section>
  );
}

function KeyValueTable({ rows, highlight }: { rows: [string, string][]; highlight?: (name: string) => boolean }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line">
      <table className="w-full text-xs">
        <tbody className="divide-y divide-line/60">
          {rows.map(([name, value], index) => (
            <tr key={`${name}-${index}`} className="align-top">
              <th className={`mono w-[38%] bg-panel px-3 py-1.5 text-left font-medium break-all ${highlight?.(name) ? "text-amber" : "text-soft"}`}>{name}</th>
              <td className={`mono px-3 py-1.5 break-all ${value === "[redacted]" ? "text-faint italic" : "text-muted"}`}>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BodyView({ text, truncated, omitted, mime }: { text: string | null; truncated: boolean; omitted: string | null; mime?: string | null }) {
  if (!text) {
    return <p className="flex items-center gap-2 text-sm text-muted"><Icon name="eyeOff" size={14} /> {omitted ?? "No body was stored."}</p>;
  }
  const binary = mime?.startsWith("image/") || mime?.startsWith("audio/") || mime?.startsWith("video/") || mime === "application/octet-stream";
  return (
    <div className="space-y-2">
      {truncated ? <p className="text-xs text-amber">Truncated to the capture limit.</p> : null}
      {binary ? <p className="text-sm text-muted">Binary content is described by its type and size, not rendered.</p> : <JsonTree text={text} />}
    </div>
  );
}

const PHASES = [
  { key: "dnsTime", label: "DNS lookup", color: "var(--color-sky)" },
  { key: "connectTime", label: "TCP connect", color: "var(--color-violet)" },
  { key: "tlsTime", label: "TLS handshake", color: "var(--color-pink)" },
  { key: "ttfb", label: "Waiting (TTFB)", color: "var(--color-signal)" },
  { key: "downloadTime", label: "Content download", color: "var(--color-amber)" },
] as const;

function Timing({ request }: { request: RequestDetail }) {
  const timing = request.timing;
  if (!timing) return <p className="text-muted">Chrome did not report timing for this request.</p>;
  const values = PHASES.map((phase) => ({ ...phase, value: timing[phase.key] }));
  const sum = values.reduce((total, item) => total + (item.value ?? 0), 0) || timing.totalDuration || 1;
  const offsets = values.map((_, index) => values.slice(0, index).reduce((total, item) => total + (item.value ?? 0), 0));
  const reused = timing.dnsTime === null && timing.connectTime === null;
  return (
    <div className="space-y-5">
      <div className="flex items-baseline justify-between">
        <p className="panel-title">Total</p>
        <p className="mono text-2xl font-semibold" style={{ color: latencyTone(timing.totalDuration) }}>{formatMs(timing.totalDuration)}</p>
      </div>
      <div className="flex h-3 overflow-hidden rounded-full bg-panel">
        {values.map((item) => (item.value ? <span key={item.key} style={{ width: `${(item.value / sum) * 100}%`, background: item.color }} title={`${item.label}: ${formatMs(item.value)}`} /> : null))}
      </div>
      <div className="space-y-2.5">
        {values.map((item, index) => {
          const left = ((offsets[index] ?? 0) / sum) * 100;
          const width = ((item.value ?? 0) / sum) * 100;
          return (
            <div key={item.key} className="grid grid-cols-[130px_1fr_72px] items-center gap-3 text-xs">
              <span className="flex items-center gap-2 text-soft">
                <span className="size-2 rounded-sm" style={{ background: item.color }} />
                {item.label}
              </span>
              <span className="relative h-2 rounded-full bg-panel">
                {item.value ? <span className="absolute h-2 rounded-full" style={{ left: `${left}%`, width: `${Math.max(width, 1)}%`, background: item.color }} /> : null}
              </span>
              <span className="mono text-right text-muted">{item.value === null || item.value === undefined ? "—" : formatMs(item.value)}</span>
            </div>
          );
        })}
      </div>
      {reused ? <p className="text-xs text-muted">No DNS or connect phase: the browser reused an existing connection.</p> : null}
    </div>
  );
}

function Initiator({ request }: { request: RequestDetail }) {
  const initiator = request.initiator;
  if (!initiator?.type) return <p className="text-muted">No initiator was recorded.</p>;
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-line bg-panel px-4 py-3">
        <p className="text-[10.5px] tracking-wider text-muted uppercase">Triggered by</p>
        <p className="mono mt-1 text-sm">
          <span className="text-signal">{initiator.type}</span>
          {initiator.url ? <span className="break-all text-muted"> · {initiator.url}</span> : null}
          {initiator.lineNumber !== undefined ? <span className="text-faint">:{initiator.lineNumber + 1}:{(initiator.columnNumber ?? 0) + 1}</span> : null}
        </p>
      </div>
      {initiator.stack?.length ? (
        <Section title="Call stack">
          <ol className="overflow-hidden rounded-lg border border-line">
            {initiator.stack.map((frame, index) => (
              <li key={`${frame.url}-${index}`} className="mono flex gap-3 border-b border-line/60 px-3 py-1.5 text-[11.5px] last:border-0">
                <span className="w-5 shrink-0 text-faint">{index}</span>
                <span className="shrink-0 text-amber">{frame.functionName || "(anonymous)"}</span>
                <span className="min-w-0 truncate text-muted" title={frame.url}>{splitUrl(frame.url).path || frame.url}:{frame.lineNumber + 1}</span>
              </li>
            ))}
          </ol>
        </Section>
      ) : (
        <p className="text-xs text-muted">Chrome did not include a stack trace.</p>
      )}
    </div>
  );
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="panel-title">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function ReplayForm({ scanId, request }: { scanId: string; request: RequestDetail }) {
  const [method, setMethod] = useState(request.method);
  const [url, setUrl] = useState(request.url);
  const [headers, setHeaders] = useState(editableHeaders(request.requestHeaders));
  const [body, setBody] = useState(request.requestPayload ?? "");
  const [confirmed, setConfirmed] = useState(false);
  const [confirmMutation, setConfirmMutation] = useState(false);
  const [result, setResult] = useState<ReplayResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const mutating = ["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase());

  async function send() {
    setPending(true);
    setMessage(null);
    setResult(null);
    try {
      const created = await api<{ replay: { id: string } }>(`/api/v1/scans/${scanId}/requests/${request.id}/replays`, {
        method: "POST",
        body: JSON.stringify({ method, url, headers: headerObject(headers), body: body || null, confirmed, confirmMutation, sendCredentials: false }),
      });
      setResult(await waitForReplay(scanId, created.replay.id));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Replay failed.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 rounded-lg border border-line bg-panel px-3 py-2.5 text-xs text-muted">
        <Icon name="shield" size={14} className="mt-px shrink-0 text-signal" />
        The worker re-sends this request from the sandbox. Cookies and authorization are stripped, and the URL policy is checked again on every redirect.
      </p>
      <div className="grid grid-cols-[110px_1fr] gap-2">
        <input className="field mono" value={method} onChange={(event) => setMethod(event.target.value.toUpperCase())} aria-label="Method" />
        <input className="field mono text-xs" value={url} onChange={(event) => setUrl(event.target.value)} aria-label="URL" />
      </div>
      <label className="block">
        <span className="text-xs text-soft">Headers <span className="text-faint">— one per line</span></span>
        <textarea className="field mono mt-1 h-28 text-xs" value={headers} onChange={(event) => setHeaders(event.target.value)} />
      </label>
      <label className="block">
        <span className="text-xs text-soft">Body</span>
        <textarea className="field mono mt-1 h-28 text-xs" value={body} onChange={(event) => setBody(event.target.value)} />
      </label>
      <div className="space-y-2 text-xs">
        <label className="flex items-center gap-2 text-soft">
          <input checked={confirmed} type="checkbox" className="accent-[var(--color-signal)]" onChange={(event) => setConfirmed(event.target.checked)} />
          I want to send this request
        </label>
        {mutating ? (
          <label className="flex items-center gap-2 text-amber">
            <input checked={confirmMutation} type="checkbox" className="accent-[var(--color-amber)]" onChange={(event) => setConfirmMutation(event.target.checked)} />
            {method} can change data on the server. Send it anyway.
          </label>
        ) : null}
      </div>
      <button className="btn-primary" disabled={pending || !confirmed} type="button" onClick={() => void send()}>
        <Icon name="play" size={14} /> {pending ? "Sending…" : "Replay request"}
      </button>
      {message ? <p className="text-sm text-rose">{message}</p> : null}
      {result ? <ReplayOutcome original={request} replay={result} /> : null}
    </div>
  );
}

function ReplayOutcome({ original, replay }: { original: RequestDetail; replay: ReplayResult }) {
  if (replay.status !== "COMPLETED") {
    return <p className="rounded-lg border border-rose/30 bg-rose/10 px-3 py-2 text-sm text-rose">{replay.errorMessage ?? "Replay failed."}</p>;
  }
  const delta = replay.replayDuration !== null && original.totalDuration !== null ? replay.replayDuration - original.totalDuration : null;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line">
        <div className="bg-panel px-4 py-3">
          <p className="text-[10.5px] tracking-wider text-muted uppercase">Status</p>
          <p className="mono mt-1 flex items-center gap-2 text-sm">
            <StatusCode code={original.statusCode} /> <Icon name="arrow" size={12} className="text-faint" /> <StatusCode code={replay.replayStatus} />
          </p>
        </div>
        <div className="bg-panel px-4 py-3">
          <p className="text-[10.5px] tracking-wider text-muted uppercase">Duration</p>
          <p className="mono mt-1 text-sm">
            {formatMs(original.totalDuration)} → {formatMs(replay.replayDuration)}
            {delta !== null ? <span className={delta > 0 ? "ml-2 text-amber" : "ml-2 text-signal"}>{delta > 0 ? "+" : ""}{formatMs(delta)}</span> : null}
          </p>
        </div>
      </div>
      {replay.responseExcerpt ? <JsonTree text={replay.responseExcerpt.slice(0, 4000)} /> : <p className="text-xs text-muted">No response body stored.</p>}
    </div>
  );
}

function editableHeaders(headers: Record<string, string> | null): string {
  if (!headers) return "";
  return Object.entries(headers)
    .filter(([name, value]) => value !== "[redacted]" && !name.startsWith(":") && !isNoiseHeader(name) && !["authorization", "cookie", "set-cookie", "proxy-authorization"].includes(name.toLowerCase()))
    .map(([name, value]) => `${name}: ${value}`)
    .join("\n");
}

function headerObject(text: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const index = line.indexOf(":");
    if (index <= 0) continue;
    headers[line.slice(0, index).trim()] = line.slice(index + 1).trim();
  }
  return headers;
}

async function waitForReplay(scanId: string, replayId: string): Promise<ReplayResult> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const body = await api<{ replay: ReplayResult }>(`/api/v1/scans/${scanId}/replays/${replayId}`);
    if (body.replay.status === "COMPLETED" || body.replay.status === "FAILED") return body.replay;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return { status: "PENDING", replayStatus: null, originalStatus: null, replayDuration: null, originalDuration: null, responseExcerpt: null, errorMessage: "The replay is still running." };
}

interface ReplayResult {
  status: string;
  replayStatus: number | null;
  originalStatus: number | null;
  replayDuration: number | null;
  originalDuration: number | null;
  responseExcerpt: string | null;
  errorMessage: string | null;
}
