"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icon, Logo } from "@/components/ui";
import { api, clearToken, readToken, writeToken, type HealthReport } from "@/lib/client";

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [health, setHealth] = useState<HealthReport | null | "unreachable">(null);

  useEffect(() => {
    let cancelled = false;
    async function restore() {
      if (readToken()) {
        if (!cancelled) setReady(true);
        return;
      }
      const refreshed = await fetch(new URL("/api/v1/auth/refresh", process.env.API_URL), {
        method: "POST",
        credentials: "include",
      }).catch(() => null);
      if (!refreshed?.ok) {
        router.replace("/login");
        return;
      }
      const body = (await refreshed.json()) as { accessToken: string };
      writeToken(body.accessToken);
      if (!cancelled) setReady(true);
    }
    void restore();
    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      const response = await fetch(new URL("/api/v1/health", process.env.API_URL), { cache: "no-store" }).catch(() => null);
      if (cancelled) return;
      if (!response || (response.status !== 200 && response.status !== 503)) {
        setHealth("unreachable");
        return;
      }
      setHealth((await response.json()) as HealthReport);
    }
    void poll();
    const timer = setInterval(() => void poll(), 15_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  async function signOut() {
    await api("/api/v1/auth/logout", { method: "POST" }).catch(() => undefined);
    clearToken();
    router.replace("/login");
  }

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="flex items-center gap-3 text-sm text-muted">
          <Logo size={22} />
          <span>Restoring session…</span>
        </div>
      </div>
    );
  }

  const nav = [{ href: "/app", label: "Scans", icon: "radar" as const }];

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[232px_1fr]">
      <aside className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-line bg-base/85 px-4 py-3 backdrop-blur lg:h-screen lg:flex-col lg:items-stretch lg:justify-start lg:border-r lg:border-b-0 lg:px-4 lg:py-5">
        <Link href="/app" className="flex items-center gap-2.5 px-2">
          <Logo />
          <div className="leading-tight">
            <p className="font-semibold tracking-tight">Netskope</p>
            <p className="mono hidden text-[10px] text-muted lg:block">api observatory</p>
          </div>
        </Link>

        <nav className="flex gap-1 lg:mt-8 lg:flex-col">
          {nav.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/scans`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
                  active ? "bg-raised text-ink shadow-[inset_0_0_0_1px_var(--color-line-strong)]" : "text-muted hover:bg-raised/60 hover:text-soft"
                }`}
              >
                <Icon name={item.icon} className={active ? "text-signal" : ""} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 lg:mt-auto lg:flex-col lg:items-stretch">
          <SystemPill health={health} />
          <button className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-muted transition-colors hover:bg-raised/60 hover:text-soft" type="button" onClick={() => void signOut()}>
            <Icon name="out" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 sm:px-8 lg:py-8">{children}</main>
    </div>
  );
}

function SystemPill({ health }: { health: HealthReport | null | "unreachable" }) {
  if (health === null) {
    return <div className="skeleton hidden h-[52px] lg:block" />;
  }
  const down =
    health === "unreachable"
      ? ["api"]
      : Object.entries(health.checks)
          .filter(([, value]) => value === "down")
          .map(([name]) => name);
  const ok = down.length === 0;
  const color = ok ? "var(--color-signal)" : "var(--color-amber)";
  return (
    <div className="hidden rounded-lg border border-line bg-panel px-3 py-2.5 lg:block" title={ok ? "API, worker, Redis and PostgreSQL are up" : `Down: ${down.join(", ")}`}>
      <p className="flex items-center gap-2 text-xs font-medium" style={{ color }}>
        <span className="size-1.5 rounded-full animate-pulse-ring" style={{ background: color, color }} />
        {ok ? "All systems up" : "Degraded"}
      </p>
      <p className="mono mt-0.5 text-[10.5px] text-muted">{ok ? "api · worker · redis · pg" : `${down.join(", ")} down`}</p>
    </div>
  );
}
