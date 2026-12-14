# syntax=docker/dockerfile:1

# The app is a pnpm workspace: the Fastify API plus a React web client.
# The final image runs a single Node process that serves both /api and the built UI.
FROM node:24.23.0-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

FROM base AS build
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/api-client/package.json packages/api-client/
COPY packages/contract/package.json packages/contract/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM base AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    WEB_DIST_DIR=/app/web
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/api-client/package.json packages/api-client/
COPY packages/contract/package.json packages/contract/
RUN pnpm install --prod --frozen-lockfile --ignore-scripts
COPY --from=build /repo/apps/api/dist apps/api/dist
COPY --from=build /repo/packages/api-client/src packages/api-client/src
COPY --from=build /repo/apps/web/dist web
USER node
EXPOSE 3000
CMD ["node", "apps/api/dist/server.js"]
