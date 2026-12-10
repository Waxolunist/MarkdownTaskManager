FROM --platform=$BUILDPLATFORM node:24-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY build.mjs ./
COPY src ./src
COPY test ./test
COPY examples/kanban_edge_cases.md ./examples/
RUN npm test && npm run build

FROM nginxinc/nginx-unprivileged:1.31.7-alpine AS runtime
USER root
RUN apk upgrade --no-cache
COPY --from=builder /app/task-manager.html /usr/share/nginx/html/index.html
USER 101
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s \
  CMD wget --quiet --tries=1 --spider http://127.0.0.1:8080/
