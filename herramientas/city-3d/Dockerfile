FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS bun
COPY --from=oven/bun:1.3.2 /usr/local/bin/bun /usr/local/bin/bun
COPY package.json bun.lock bunfig.toml ./

FROM bun AS build
RUN bun install --frozen-lockfile
COPY . .
# Next.js writes public variables into the browser code, so this one is needed here and not at run time.
ARG NEXT_PUBLIC_GTM_ID=
RUN NEXT_PUBLIC_GTM_ID="$NEXT_PUBLIC_GTM_ID" bun run build && rm -rf .next/cache

FROM bun AS modules
RUN bun install --frozen-lockfile --production

FROM base
# Coolify runs its health checks with curl, inside the container.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
COPY --from=modules /app/node_modules ./node_modules
# next.config.ts is read again on start, and it imports from src. Link previews read public and fonts.
COPY package.json next.config.ts tsconfig.json ./
COPY src ./src
COPY public ./public
COPY fonts ./fonts
COPY --from=build --chown=node:node /app/.next ./.next
# All the landmarks, which the build has put together from data.
COPY --from=build /app/build/landmarks.sqlite ./build/landmarks.sqlite
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD curl -fsS -o /dev/null http://127.0.0.1:3000/city || exit 1
CMD ["node", "node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]
