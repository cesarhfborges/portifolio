# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false

# ---------- dependências completas (build) ----------
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# ---------- build TypeScript + Prisma Client ----------
FROM deps AS build
COPY tsconfig.json tsconfig.build.json prisma.config.ts ./
COPY prisma ./prisma
COPY src ./src
RUN npx prisma generate && npm run build

# ---------- dependências de produção ----------
FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# ---------- desenvolvimento (docker-compose.dev.yml) ----------
# Código montado por bind mount; node_modules fica num volume próprio (binários Linux/musl).
FROM base AS dev
ENV NODE_ENV=development
RUN mkdir -p /app/node_modules /app/uploads && chown -R node:node /app
USER node
EXPOSE 3000
CMD ["sh", "-c", "npm install --no-audit --no-fund && npx prisma generate && npx prisma migrate deploy && npm run dev"]

# ---------- imagem final (produção) ----------
FROM base AS runtime
ENV NODE_ENV=production
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json prisma.config.ts .env.production .env.development docker-entrypoint.sh ./
COPY prisma ./prisma
RUN mkdir -p /app/uploads && chown -R node:node /app/uploads

USER node
EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
