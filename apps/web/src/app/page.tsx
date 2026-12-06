import Link from "next/link";
import { Icon, Logo, type IconName } from "@/components/ui";
import { ServiceStatus } from "@/components/service-status";
import { getHealth } from "@/lib/api";

const capabilities: { icon: IconName; title: string; body: string }[] = [
  {
    icon: "filter",
    title: "Signal, not noise",
    body: "Every request is classified. Analytics beacons, icon fetches, CORS preflights and framework payloads are set aside, so the endpoint list is the API your front end actually depends on.",
  },
  {
    icon: "api",
    title: "Endpoints, not URLs",
    body: "Calls are grouped into templates like /users/{id}. GraphQL and JSON-RPC operations are named. Each endpoint shows its query keys, statuses, latency percentiles and inferred field types.",
  },
  {
    icon: "test",
    title: "Contracts from evidence",
    body: "Status, content-type, field-presence and latency checks are generated from what was observed — and two scans can be diffed to catch an endpoint that appeared, vanished or changed shape.",
  },
  {
    icon: "shield",
    title: "Safe by construction",
    body: "Chromium runs in an isolated worker with a public-URL policy on every hop. Credentials are redacted, bodies are opt-in, and auth or payment payloads are never stored.",
  },
];

export default async function HomePage() {
  const health = await getHealth();
  const statuses = {
    api: health ? ("up" as const) : ("down" as const),
    postgres: health?.checks.postgres ?? ("unknown" as const),
    redis: health?.checks.redis ?? ("unknown" as const),
    worker: health?.checks.worker ?? ("unknown" as const),
  };
  const healthy = health?.status === "ok";

  return (
    <main className="relative min-h-screen overflow-hidden">
      <div className="grid-bg pointer-events-none absolute inset-0 h-[720px]" />

      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo />
          <span className="font-semibold tracking-tight">Netskope</span>
        </Link>
        <nav className="flex items-center gap-2 text-sm">
          <Link className="btn border-transparent bg-transparent" href="/login">
            Sign in
          </Link>
          <Link className="btn-primary" href="/register">
            Get started <Icon name="arrow" />
          </Link>
        </nav>
      </header>

      <section className="relative mx-auto grid max-w-6xl gap-12 px-6 pt-14 pb-20 lg:grid-cols-[1.15fr_1fr] lg:items-center">
        <div className="animate-rise">
          <span className="chip chip-on">
            <span className="size-1.5 rounded-full bg-signal" /> API discovery for sites you own
          </span>
          <h1 className="mt-6 text-5xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">
            See the API your
            <br />
            website{" "}
            <span className="bg-gradient-to-r from-signal via-sky to-violet bg-clip-text text-transparent">actually calls.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-soft">
            Point Netskope at a URL. A sandboxed Chromium loads the page, records every request over the DevTools protocol, and
            turns the traffic into an endpoint map with timings, schemas and regression checks.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link className="btn-primary px-5 py-2.5 text-base" href="/register">
              Run your first scan <Icon name="arrow" />
            </Link>
            <Link className="btn px-5 py-2.5 text-base" href="/login">
              I have an account
            </Link>
          </div>
        </div>

        <div className="panel animate-rise p-5 [animation-delay:120ms]">
          <div className="flex items-center justify-between">
            <p className="panel-title">Live system</p>
            <span className={`mono text-xs ${healthy ? "text-signal" : "text-amber"}`}>
              {health ? (healthy ? "all systems nominal" : "degraded") : "api unreachable"}
            </span>
          </div>
          <Pipeline statuses={statuses} />
          <div className="mt-4 divide-y divide-line">
            <ServiceStatus name="API" detail="Fastify · validation, auth, orchestration" status={statuses.api} />
            <ServiceStatus name="Worker" detail="Chromium · one isolated context per scan" status={statuses.worker} />
            <ServiceStatus name="Redis" detail="BullMQ queue · worker heartbeat" status={statuses.redis} />
            <ServiceStatus name="PostgreSQL" detail="Requests, responses, timings" status={statuses.postgres} />
          </div>
        </div>
      </section>

      <section className="relative mx-auto max-w-6xl px-6 pb-24">
        <div className="grid gap-4 md:grid-cols-2">
          {capabilities.map((item, index) => (
            <article
              key={item.title}
              className="panel group animate-rise p-6 transition-colors hover:border-line-strong"
              style={{ animationDelay: `${200 + index * 70}ms` }}
            >
              <div className="grid size-9 place-items-center rounded-lg border border-signal/25 bg-signal/10 text-signal">
                <Icon name={item.icon} />
              </div>
              <h2 className="mt-4 text-base font-semibold">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{item.body}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="relative border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-6 text-xs text-muted">
          <span className="flex items-center gap-2">
            <Logo size={18} /> Netskope — website API discovery and performance intelligence
          </span>
          <span className="mono">web :3010 · api :3011 · worker</span>
        </div>
      </footer>
    </main>
  );
}

function Pipeline({ statuses }: { statuses: Record<"api" | "postgres" | "redis" | "worker", "up" | "down" | "unknown"> }) {
  const nodes = [
    { id: "web", label: "Web", sub: "Next.js", status: "up" as const },
    { id: "api", label: "API", sub: "Fastify", status: statuses.api },
    { id: "redis", label: "Queue", sub: "Redis", status: statuses.redis },
    { id: "worker", label: "Worker", sub: "Chromium", status: statuses.worker },
  ];
  const color = (status: string) => (status === "up" ? "var(--color-signal)" : status === "down" ? "var(--color-rose)" : "var(--color-faint)");
  return (
    <div className="relative mt-5 rounded-lg border border-line bg-base/70 px-3 py-5">
      <div className="flex items-center justify-between gap-1">
        {nodes.map((node, index) => (
          <div key={node.id} className="flex flex-1 items-center">
            <div className="flex flex-col items-center gap-1.5 text-center">
              <div
                className="grid size-11 place-items-center rounded-xl border bg-raised"
                style={{ borderColor: `color-mix(in oklab, ${color(node.status)} 45%, transparent)`, boxShadow: `0 0 24px -8px ${color(node.status)}` }}
              >
                <span className="size-2 rounded-full" style={{ background: color(node.status) }} />
              </div>
              <span className="text-xs font-medium">{node.label}</span>
              <span className="mono text-[10px] text-muted">{node.sub}</span>
            </div>
            {index < nodes.length - 1 ? (
              <div className="relative mx-1 mb-8 h-px flex-1 overflow-hidden bg-line-strong">
                {node.status === "up" && nodes[index + 1]?.status === "up" ? (
                  <span className="animate-scan absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-signal to-transparent" />
                ) : null}
              </div>
            ) : null}
          </div>
        ))}
      </div>
      <p className="mono mt-1 text-center text-[10px] text-faint">PostgreSQL stores every captured exchange</p>
    </div>
  );
}
