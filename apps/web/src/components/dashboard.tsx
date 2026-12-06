"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Empty, ErrorNote, Icon, ScanStatus, Skeleton, Stat } from "@/components/ui";
import { api, type ScanRecord } from "@/lib/client";
import { formatMs, relativeTime, scanDuration, splitUrl } from "@/lib/format";

export function Dashboard() {
  const [scans, setScans] = useState<ScanRecord[] | null>(null);
  const [url, setUrl] = useState("");
  const [captureBodies, setCaptureBodies] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [filter, setFilter] = useState("");

  async function load() {
    const body = await api<{ scans: ScanRecord[] }>("/api/v1/scans");
    setScans(body.scans);
  }

  useEffect(() => {
    let cancelled = false;
    api<{ scans: ScanRecord[] }>("/api/v1/scans")
      .then((body) => {
        if (!cancelled) setScans(body.scans);
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load scans."));
    return () => {
      cancelled = true;
    };
  }, []);

  const live = scans?.some((scan) => scan.status === "PENDING" || scan.status === "RUNNING") ?? false;
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => void load().catch(() => undefined), 2500);
    return () => clearInterval(timer);
  }, [live]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const target = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    try {
      await api("/api/v1/scans", { method: "POST", body: JSON.stringify({ url: target, captureBodies }) });
      setUrl("");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start the scan.");
    } finally {
      setPending(false);
    }
  }

  const stats = useMemo(() => {
    const list = scans ?? [];
    const completed = list.filter((scan) => scan.status === "COMPLETED");
    const durations = completed.map((scan) => scanDuration(scan.startedAt, scan.completedAt)).filter((value): value is number => value !== null);
    return {
      total: list.length,
      completed: completed.length,
      failed: list.filter((scan) => scan.status === "FAILED").length,
      active: list.filter((scan) => scan.status === "PENDING" || scan.status === "RUNNING").length,
      sites: new Set(list.map((scan) => splitUrl(scan.url).host)).size,
      avgDuration: durations.length ? durations.reduce((sum, value) => sum + value, 0) / durations.length : null,
    };
  }, [scans]);

  const visible = (scans ?? []).filter((scan) => !filter || scan.url.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div className="mx-auto max-w-6xl">
      <header className="animate-rise">
        <p className="panel-title">Workspace</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Scans</h1>
        <p className="mt-1.5 text-sm text-muted">Load a page in an isolated Chromium and map the APIs it calls.</p>
      </header>

      <form onSubmit={onSubmit} className="panel relative mt-6 animate-rise overflow-hidden p-2 [animation-delay:60ms]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-signal/60 to-transparent" />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center gap-3 rounded-lg bg-base px-3">
            <Icon name="globe" className="shrink-0 text-muted" />
            <input
              className="mono w-full bg-transparent py-3 text-sm text-ink outline-none placeholder:text-faint"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://your-app.com/dashboard"
              aria-label="URL to scan"
              required
            />
          </div>
          <button className="btn-primary py-3 sm:px-6" type="submit" disabled={pending}>
            {pending ? (
              <>
                <span className="size-3.5 animate-spin rounded-full border-2 border-void/30 border-t-void" /> Queuing…
              </>
            ) : (
              <>
                <Icon name="scan" /> Scan
              </>
            )}
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-2 pt-3 pb-1">
          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-soft">
            <Toggle checked={captureBodies} onChange={setCaptureBodies} />
            Capture response bodies
            <span className="text-faint">· redacted, ≤64 KB text, never auth or payment paths</span>
          </label>
          <span className="mono text-[11px] text-faint">public http(s) only · 30 scans / 10 min</span>
        </div>
      </form>
      {error ? <div className="mt-3"><ErrorNote>{error}</ErrorNote></div> : null}

      <section className="mt-6 grid animate-rise grid-cols-2 gap-3 [animation-delay:120ms] lg:grid-cols-4">
        <Stat label="Scans" value={scans ? stats.total : "–"} hint={`${stats.sites} site${stats.sites === 1 ? "" : "s"}`} accent="var(--color-signal)" />
        <Stat label="Completed" value={scans ? stats.completed : "–"} hint={stats.total ? `${Math.round((stats.completed / stats.total) * 100)}% success` : "no scans yet"} />
        <Stat label="Failed" value={scans ? stats.failed : "–"} hint={stats.active ? `${stats.active} in progress` : "none in progress"} accent={stats.failed ? "var(--color-rose)" : undefined} />
        <Stat label="Avg capture" value={formatMs(stats.avgDuration)} hint="start → stored" />
      </section>

      <section className="panel mt-6 animate-rise overflow-hidden [animation-delay:180ms]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <p className="panel-title">History</p>
            {live ? (
              <span className="mono flex items-center gap-1.5 text-[11px] text-amber">
                <span className="size-1.5 animate-pulse-ring rounded-full bg-amber text-amber" /> live
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-line bg-base px-2.5">
            <Icon name="search" size={14} className="text-faint" />
            <input className="w-44 bg-transparent py-1.5 text-xs outline-none placeholder:text-faint" placeholder="Filter by URL" value={filter} onChange={(event) => setFilter(event.target.value)} />
          </div>
        </div>

        {scans === null ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2].map((item) => (
              <Skeleton key={item} className="h-12" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <Empty title={scans.length ? "No scans match that filter" : "No scans yet"}>
            {scans.length ? "Try a different host or path." : "Paste the URL of a page you own above. The first scan usually completes in a few seconds."}
          </Empty>
        ) : (
          <ul className="divide-y divide-line">
            {visible.map((scan) => (
              <ScanRow key={scan.id} scan={scan} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function ScanRow({ scan }: { scan: ScanRecord }) {
  const { host, path, query } = splitUrl(scan.url);
  const duration = scanDuration(scan.startedAt, scan.completedAt);
  return (
    <li>
      <Link href={`/app/scans/${scan.id}`} className="group flex items-center gap-4 px-4 py-3 transition-colors hover:bg-raised/60">
        <div className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-base text-sm font-semibold text-soft uppercase">
          {host.replace(/^www\./, "").charAt(0) || "?"}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">
            {host}
            <span className="mono font-normal text-muted">
              {path}
              {query}
            </span>
          </p>
          <p className="mt-0.5 truncate text-xs text-muted">
            {scan.status === "FAILED" && scan.errorMessage ? (
              <span className="text-rose/90">{scan.errorMessage}</span>
            ) : (
              <>
                {relativeTime(scan.createdAt)}
                {duration !== null ? <> · captured in {formatMs(duration)}</> : null}
                {scan.captureBodies ? <> · bodies on</> : null}
              </>
            )}
          </p>
        </div>
        <ScanStatus status={scan.status} />
        <Icon name="arrow" className="text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-soft" />
      </Link>
    </li>
  );
}

export function Toggle({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-[18px] w-8 shrink-0 rounded-full border transition-colors ${checked ? "border-signal/50 bg-signal/30" : "border-line-strong bg-raised"}`}
    >
      <span className={`absolute top-px size-3.5 rounded-full transition-all ${checked ? "left-[15px] bg-signal" : "left-px bg-muted"}`} />
    </button>
  );
}
