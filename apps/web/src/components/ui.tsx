"use client";

import { useState, type ReactNode } from "react";
import type { ScanRecord, TrafficKind } from "@/lib/client";
import { KIND_META, METHOD_COLOR, statusTone } from "@/lib/format";

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="url(#lg-bg)" stroke="rgb(255 255 255 / 0.08)" />
      <circle cx="16" cy="16" r="8.5" stroke="var(--color-signal)" strokeOpacity="0.35" />
      <circle cx="16" cy="16" r="4.5" stroke="var(--color-signal)" strokeOpacity="0.7" />
      <path d="M16 16 L25 9" stroke="var(--color-signal)" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="16" cy="16" r="1.8" fill="var(--color-signal)" />
      <circle cx="22.5" cy="20.5" r="1.3" fill="var(--color-pink)" />
      <circle cx="10" cy="12" r="1.1" fill="var(--color-violet)" />
      <defs>
        <linearGradient id="lg-bg" x1="0" y1="0" x2="32" y2="32">
          <stop stopColor="#15202c" />
          <stop offset="1" stopColor="#0a0f15" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function MethodBadge({ method, className = "" }: { method: string; className?: string }) {
  const color = METHOD_COLOR[method.toUpperCase()] ?? "var(--color-soft)";
  return (
    <span
      className={`mono inline-flex min-w-[3.6rem] items-center justify-center rounded-md px-1.5 py-0.5 text-[10.5px] font-bold tracking-wide ${className}`}
      style={{ color, background: `color-mix(in oklab, ${color} 13%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${color} 28%, transparent)` }}
    >
      {method.toUpperCase()}
    </span>
  );
}

export function StatusCode({ code, failure }: { code: number | null; failure?: string | null }) {
  const color = statusTone(code, Boolean(failure));
  const label = code ?? (failure ? "ERR" : "—");
  return (
    <span className="mono inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color }} title={failure ?? undefined}>
      <span className="size-1.5 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}

export function KindBadge({ kind, title }: { kind: TrafficKind; title?: string }) {
  const meta = KIND_META[kind];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{ color: meta.color, background: `color-mix(in oklab, ${meta.color} 11%, transparent)` }}
      title={title ?? meta.hint}
    >
      <span className="size-1.5 rounded-full" style={{ background: meta.color }} />
      {meta.label}
    </span>
  );
}

export function PartyBadge({ party, service }: { party: "first" | "third"; service?: string | null }) {
  if (party === "first" && !service) return null;
  return (
    <span className="inline-flex items-center rounded-md border border-line px-1.5 py-px text-[10.5px] text-muted">
      {service ?? (party === "third" ? "3rd-party" : "1st-party")}
    </span>
  );
}

/** Renders an endpoint template with dynamic segments highlighted. */
export function PathText({ path, className = "" }: { path: string; className?: string }) {
  const parts = path.split(/(\{[^}]+\})/g);
  return (
    <span className={`mono break-all ${className}`}>
      {parts.map((part, index) =>
        /^\{[^}]+\}$/.test(part) ? (
          <span key={index} className="rounded bg-violet/15 px-0.5 text-violet">
            {part}
          </span>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </span>
  );
}

export function ScanStatus({ status }: { status: ScanRecord["status"] }) {
  const map = {
    COMPLETED: { color: "var(--color-signal)", label: "Completed" },
    FAILED: { color: "var(--color-rose)", label: "Failed" },
    RUNNING: { color: "var(--color-amber)", label: "Capturing" },
    PENDING: { color: "var(--color-sky)", label: "Queued" },
  } as const;
  const item = map[status];
  const live = status === "RUNNING" || status === "PENDING";
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium"
      style={{ color: item.color, background: `color-mix(in oklab, ${item.color} 12%, transparent)` }}
    >
      <span className={`size-1.5 rounded-full ${live ? "animate-pulse-ring" : ""}`} style={{ background: item.color, color: item.color }} />
      {item.label}
    </span>
  );
}

export function Stat({
  label,
  value,
  unit,
  hint,
  accent,
  children,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  accent?: string;
  children?: ReactNode;
}) {
  return (
    <div className="panel relative overflow-hidden px-4 py-3.5">
      {accent ? <span className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} /> : null}
      <p className="panel-title">{label}</p>
      <p className="mt-1.5 flex items-baseline gap-1 text-2xl font-semibold tracking-tight">
        <span className="mono">{value}</span>
        {unit ? <span className="text-sm font-normal text-muted">{unit}</span> : null}
      </p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
      {children}
    </div>
  );
}

export function Empty({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <div className="grid size-10 place-items-center rounded-xl border border-line bg-raised text-muted">{icon ?? <Icon name="radar" />}</div>
      <p className="text-sm font-medium text-soft">{title}</p>
      {children ? <div className="max-w-md text-sm text-muted">{children}</div> : null}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} />;
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-lg border border-rose/30 bg-rose/10 px-3 py-2 text-sm text-rose">
      <Icon name="alert" className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

export function CopyButton({ text, label = "Copy", className = "" }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={`btn px-2 py-1 text-xs ${className}`}
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        });
      }}
    >
      <Icon name={copied ? "check" : "copy"} />
      {copied ? "Copied" : label}
    </button>
  );
}

const ICONS = {
  radar: "M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 12m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M12 12l6-6",
  scan: "M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M4 12h16",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  api: "M8 9l-3 3 3 3M16 9l3 3-3 3M13.5 6l-3 12",
  test: "M9 3h6M10 3v6L5 18a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3",
  diff: "M6 3v12M18 9v12M6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM18 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM6 15c0-4 12-2 12-6",
  graph: "M5 6a2 2 0 1 0 0-.01M19 6a2 2 0 1 0 0-.01M12 18a2 2 0 1 0 0-.01M6.5 7.5l4.5 9M17.5 7.5l-4.5 9M7 6h10",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  overview: "M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z",
  download: "M12 4v12M7 11l5 5 5-5M5 20h14",
  copy: "M9 9h10v10H9zM5 15V5h10",
  check: "M5 12l5 5 9-10",
  close: "M6 6l12 12M18 6L6 18",
  alert: "M12 8v5M12 16.5v.01M10.3 4.3L2.6 18a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0z",
  arrow: "M5 12h14M13 6l6 6-6 6",
  search: "M11 11m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M21 21l-5-5",
  out: "M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l4-4-4-4M14 12H4",
  play: "M7 5v14l11-7z",
  filter: "M4 5h16l-6 8v6l-4-2v-4z",
  shield: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z",
  bolt: "M13 3L5 14h6l-1 7 8-11h-6z",
  layers: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",
  clock: "M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v5l3 2",
  globe: "M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z",
  eyeOff: "M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-2.6 3.2M6.3 7.6C4.1 9.2 3 12 3 12s4 6 9 6c1.3 0 2.5-.3 3.6-.8M9.9 10a3 3 0 0 0 4.1 4.1",
  plus: "M12 5v14M5 12h14",
  zap: "M13 3L5 14h6l-1 7 8-11h-6z",
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, className = "", size = 16 }: { name: IconName; className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d={ICONS[name]} />
    </svg>
  );
}
