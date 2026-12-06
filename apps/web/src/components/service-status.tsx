import type { DependencyStatus } from "@netskope/shared";

export function ServiceStatus({
  name,
  detail,
  status,
}: {
  name: string;
  detail: string;
  status: DependencyStatus | "unknown";
}) {
  const color = status === "up" ? "var(--color-signal)" : status === "down" ? "var(--color-rose)" : "var(--color-faint)";
  const label = status === "up" ? "Operational" : status === "down" ? "Down" : "Unknown";

  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div>
        <p className="text-sm font-medium">{name}</p>
        <p className="text-xs text-muted">{detail}</p>
      </div>
      <span className="mono inline-flex items-center gap-2 text-xs" style={{ color }}>
        <span className="size-1.5 rounded-full" style={{ background: color }} />
        {label}
      </span>
    </div>
  );
}
