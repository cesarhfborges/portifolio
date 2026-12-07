# syntax=docker/dockerfile:1

# ---------- build do Angular ----------
FROM node:22-alpine AS build
WORKDIR /app
ENV PUPPETEER_SKIP_DOWNLOAD=true \
    NG_CLI_ANALYTICS=false \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx ng build --configuration production

# ---------- desenvolvimento (docker-compose.dev.yml) ----------
# ng serve com live reload; código montado por bind mount.
FROM node:22-alpine AS dev
WORKDIR /app
ENV PUPPETEER_SKIP_DOWNLOAD=true \
    NG_CLI_ANALYTICS=false \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false
RUN mkdir -p /app/node_modules /app/.angular && chown -R node:node /app
USER node
EXPOSE 4000
CMD ["sh", "-c", "npm install --no-audit --no-fund && npx ng serve --host 0.0.0.0 --port 4000"]

# ---------- servidor Node mínimo (sem nginx) — produção ----------
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=4000 \
    DIST_DIR=/app/dist/browser
COPY --from=build /app/dist/browser ./dist/browser
COPY server ./server
USER node
EXPOSE 4000
CMD ["node", "server/server.mjs"]
