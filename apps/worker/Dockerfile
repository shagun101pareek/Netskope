FROM mcr.microsoft.com/playwright:v1.65.1-noble

USER root
WORKDIR /app

ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

# Enable pnpm before apt so nodesource refresh cannot shadow the Node toolchain.
RUN npm install -g pnpm@11.20.0

RUN apt-get update \
  && apt-get install -y --no-install-recommends iptables \
  && rm -rf /var/lib/apt/lists/*

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY apps ./apps
COPY packages ./packages
COPY infra/docker/worker-egress.sh /usr/local/bin/worker-egress.sh

RUN chmod +x /usr/local/bin/worker-egress.sh \
  && pnpm install --frozen-lockfile \
  && pnpm --filter @netskope/database exec prisma generate

ENV NODE_ENV=production
ENV EGRESS_GUARD=0

ENTRYPOINT ["/usr/local/bin/worker-egress.sh"]
CMD ["pnpm", "--filter", "@netskope/worker", "start"]
