# syntax=docker/dockerfile:1

# ---------- build do Angular ----------
FROM node:22-alpine AS build
WORKDIR /app
ENV NG_CLI_ANALYTICS=false \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx ng build --configuration production

# ---------- desenvolvimento (docker-compose.dev.yml) ----------
# ng serve em /admin/ com live reload; código montado por bind mount.
FROM node:22-alpine AS dev
WORKDIR /app
ENV NG_CLI_ANALYTICS=false \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false
RUN mkdir -p /app/node_modules /app/.angular && chown -R node:node /app
USER node
EXPOSE 4100
CMD ["sh", "-c", "npm install --no-audit --no-fund && npx ng serve --host 0.0.0.0 --port 4100 --serve-path /admin/"]

# ---------- servidor Node mínimo (sem nginx) — produção ----------
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=4100 \
    DIST_DIR=/app/dist/painel/browser
COPY --from=build /app/dist/painel/browser ./dist/painel/browser
COPY server ./server
USER node
EXPOSE 4100
CMD ["node", "server/server.mjs"]
