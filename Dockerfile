# The studio and every client shop, rendered by one Node server (see backend/deploy/README.md).
FROM oven/bun:1 AS build
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile
COPY . .
# Both are baked into the browser files, so changing the studio's host needs a new build.
ARG STUDIO_HOST
RUN test -n "$STUDIO_HOST" || (echo "STUDIO_HOST is required" && exit 1)
# Same origin for the API: Caddy serves /api on every host.
RUN VITE_API_BASE_URL= VITE_STUDIO_HOST="$STUDIO_HOST" NITRO_PRESET=node-server bunx vite build

FROM node:22-alpine
WORKDIR /app
COPY --from=build /app/.output ./.output
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
