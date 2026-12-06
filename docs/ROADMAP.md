# Netskope — Production Roadmap

Prioritized plan after the Stage 1 repository audit (Nov 2026).

## Current state (audit summary)

**Already solid**

- Auth (Argon2id, JWT, refresh rotation), per-user scan ownership
- BullMQ scan + replay queues, worker heartbeat, Chromium CDP capture
- Classification, timing phases, initiator capture, redaction, opt-in bodies
- API Explorer / schema inference / observed tests / compare / deps / analytics / replay / export (mostly derived at read time)
- App-level SSRF checks on admission, navigation, each request, and redirects

**Gaps that block production confidence**

| Priority | Gap |
| --- | --- |
| P0 | Stuck `RUNNING` / abandoned `PENDING` scans never recovered |
| P0 | BullMQ default ~30s lock vs 45s capture (stall / double-run risk) |
| P0 | No dead-letter queue for final failures |
| P0 | Host allow cache lasted the whole scan (DNS TOCTOU / rebinding window) |
| P1 | No network-level egress controls around the worker |
| P1 | Endpoints / schemas / tests not durably versioned |
| P2 | Web Vitals, HAR, OpenAPI export, API Collections, canvas dependency graph |
| P2 | OpenTelemetry / Prometheus / Grafana |

## Stage execution order

1. **Reliability and security (Stage 2)** — in progress / this change set  
2. **API Intelligence (Stage 3)** — persist endpoint aggregates, schema versions, stronger contract tests + change reports  
3. **Performance Intelligence (Stage 4)** — Web Vitals, bottleneck findings, waterfall UX  
4. **Developer Experience (Stage 5)** — HAR, OpenAPI, collections, interactive dependency graph  
5. **UI and Observability (Stage 6)** — dark inspector polish, OTel, metrics

## Stage 2 checklist

- [x] Stuck-job reconciler (API + worker)
- [x] Refresh `startedAt` on RUNNING re-delivery
- [x] Align BullMQ `lockDuration` with capture wall clock
- [x] Scan / replay dead-letter queues
- [x] Short TTL host decision cache + destination address return
- [x] Internal Compose `data` network; optional egress iptables
- [x] Cross-user ownership tests for intelligence routes
- [ ] Verify `docker compose -f docker-compose.prod.yml build` on this machine (worker image installs pnpm via `npm install -g` because the Playwright base image has no `corepack`)
