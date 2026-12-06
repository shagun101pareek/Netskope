"use client";

import { useMemo, useState } from "react";
import { CopyButton, Icon } from "@/components/ui";

export function JsonTree({ text }: { text: string }) {
  const parsed = useMemo(() => {
    try {
      return { ok: true as const, value: JSON.parse(text) as unknown };
    } catch {
      return { ok: false as const, value: text };
    }
  }, [text]);
  const [query, setQuery] = useState("");
  const [raw, setRaw] = useState(false);
  const pretty = parsed.ok ? JSON.stringify(parsed.value, null, 2) : text;

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-panel">
      <div className="flex items-center gap-2 border-b border-line px-2 py-1.5">
        <Icon name="search" size={13} className="ml-1 text-faint" />
        <input className="flex-1 bg-transparent py-0.5 text-xs outline-none placeholder:text-faint" placeholder={parsed.ok ? "Filter keys and values" : "Plain text"} value={query} onChange={(event) => setQuery(event.target.value)} disabled={!parsed.ok} />
        {parsed.ok ? (
          <button type="button" className={`chip px-2 py-0.5 ${raw ? "chip-on" : ""}`} onClick={() => setRaw(!raw)}>
            raw
          </button>
        ) : null}
        <CopyButton text={pretty} />
      </div>
      <div className="mono max-h-[420px] overflow-auto px-3 py-2 text-[12px] leading-[1.6]">
        {parsed.ok && !raw ? <Node value={parsed.value} name={null} query={query.toLowerCase()} depth={0} /> : <pre className="whitespace-pre-wrap break-all text-soft">{pretty}</pre>}
      </div>
    </div>
  );
}

function Node({ value, name, query, depth }: { value: unknown; name: string | null; query: string; depth: number }) {
  const [open, setOpen] = useState(depth < 2);
  const label = name === null ? null : <span className="text-sky">{/^\d+$/.test(name) ? name : `"${name}"`}</span>;
  if (Array.isArray(value) || isObject(value)) {
    const entries = Array.isArray(value) ? value.map((item, index) => [String(index), item] as const) : Object.entries(value);
    const visible = query ? entries.filter(([key, nested]) => matches(key, nested, query)) : entries;
    if (query && visible.length === 0 && !matches(name ?? "", value, query)) return null;
    const expanded = open || Boolean(query);
    const [openBrace, closeBrace] = Array.isArray(value) ? ["[", "]"] : ["{", "}"];
    return (
      <div>
        <button className="group -ml-3 flex items-center text-left" type="button" onClick={() => setOpen((current) => !current)}>
          <span className={`w-3 text-[9px] text-faint transition-transform ${expanded ? "rotate-90" : ""}`}>▶</span>
          {label}
          {label ? <span className="text-faint">:&nbsp;</span> : null}
          <span className="text-muted">{openBrace}</span>
          {!expanded ? (
            <span className="text-faint group-hover:text-muted">
              &nbsp;{Array.isArray(value) ? `${value.length} items` : `${entries.length} keys`}&nbsp;{closeBrace}
            </span>
          ) : null}
        </button>
        {expanded ? (
          <>
            <div className="ml-1.5 border-l border-line pl-4">
              {visible.map(([key, nested]) => (
                <Node key={key} name={Array.isArray(value) ? key : key} query={query} value={nested} depth={depth + 1} />
              ))}
            </div>
            <span className="text-muted">{closeBrace}</span>
          </>
        ) : null}
      </div>
    );
  }
  const rendered = formatPrimitive(value);
  if (query && !`${name ?? ""} ${rendered}`.toLowerCase().includes(query)) return null;
  return (
    <div className="break-all">
      {label}
      {label ? <span className="text-faint">: </span> : null}
      <span style={{ color: primitiveColor(value) }}>{rendered}</span>
    </div>
  );
}

function matches(key: string, value: unknown, query: string): boolean {
  if (key.toLowerCase().includes(query)) return true;
  if (value === null || typeof value !== "object") return String(value).toLowerCase().includes(query);
  if (Array.isArray(value)) return value.some((item, index) => matches(String(index), item, query));
  return Object.entries(value).some(([nestedKey, nested]) => matches(nestedKey, nested, query));
}

function formatPrimitive(value: unknown): string {
  return typeof value === "string" ? JSON.stringify(value) : String(value);
}

function primitiveColor(value: unknown): string {
  if (value === "[redacted]") return "var(--color-faint)";
  if (typeof value === "string") return "var(--color-lime)";
  if (typeof value === "number") return "var(--color-amber)";
  if (typeof value === "boolean") return "var(--color-violet)";
  return "var(--color-muted)";
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
