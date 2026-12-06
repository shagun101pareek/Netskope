# Docker

`docker-compose.yml` at the repository root runs PostgreSQL and Redis for local development. The web app, API, and worker stay on the host so they can be restarted independently:

```bash
pnpm infra:up
pnpm dev
```

`docker-compose.prod.yml` builds the three application images and runs them with their own Postgres and Redis. It does not replace the local compose file.

```bash
export ACCESS_TOKEN_SECRET="$(openssl rand -base64 32)"
docker compose -f docker-compose.prod.yml up --build
docker compose -f docker-compose.prod.yml run --rm api pnpm --filter @netskope/database exec prisma migrate deploy
```

## Networks and SSRF

Production Compose uses two networks:

- `data` (`internal: true`) — Postgres and Redis. Not published to the host.
- `edge` — API, web, and worker publish ports / reach the public internet.

Application URL policy (`@netskope/shared/url-policy`) still validates every scan URL and every browser request. That alone does not pin Chromium's TCP connect after DNS.

Optional network egress guard:

1. Uncomment `cap_add: [NET_ADMIN]` on the `worker` service in `docker-compose.prod.yml`.
2. Start with `EGRESS_GUARD=1`.
3. The worker entrypoint (`infra/docker/worker-egress.sh`) allowlists resolved Postgres/Redis addresses, then rejects private, loopback, link-local, and metadata ranges.

```bash
EGRESS_GUARD=1 docker compose -f docker-compose.prod.yml up --build worker
```

## Images

The web image bakes `API_URL` in at build time. The default is `http://localhost:3011`, which matches the published API port. The worker image is `mcr.microsoft.com/playwright:v1.65.1-noble` so Chromium matches the Playwright version the worker imports. Set `shm_size` on that service; the compose file already does.

Do not copy `.env` into an image. Pass `DATABASE_URL`, `REDIS_URL`, and `ACCESS_TOKEN_SECRET` as environment variables. `ACCESS_TOKEN_SECRET` must be at least 32 characters. Prefer setting `POSTGRES_PASSWORD` in production instead of the Compose default.
