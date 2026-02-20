# ─── Stage 1: Dependencies ────────────────────────────────────────────────────
FROM node:20-alpine AS deps
WORKDIR /app

# openssl required by Prisma; libc6-compat for some native modules
RUN apk add --no-cache libc6-compat openssl

COPY package*.json ./
COPY prisma ./prisma/

RUN npm ci


# ─── Stage 2: Build ───────────────────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

RUN npx prisma generate
RUN npm run build


# ─── Stage 3: Production runtime ──────────────────────────────────────────────
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3070
ENV HOST=0.0.0.0
ENV DATABASE_URL="file:./data/mexican-train.db"

# su-exec lets the entrypoint fix volume ownership then drop to non-root
RUN apk add --no-cache openssl su-exec

# Non-root user the app runs as
RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 --ingroup nodejs appuser

# Copy build artifacts
COPY --from=builder --chown=appuser:nodejs /app/public        ./public
COPY --from=builder --chown=appuser:nodejs /app/.next         ./.next
COPY --from=builder --chown=appuser:nodejs /app/node_modules  ./node_modules
COPY --from=builder --chown=appuser:nodejs /app/package.json  ./package.json
COPY --from=builder --chown=appuser:nodejs /app/server.ts     ./server.ts
COPY --from=builder --chown=appuser:nodejs /app/src           ./src
COPY --from=builder --chown=appuser:nodejs /app/prisma        ./prisma
COPY --from=builder --chown=appuser:nodejs /app/tsconfig.json ./tsconfig.json

# Database directory — entrypoint will chown this after the volume mounts
RUN mkdir -p /app/data

# Entrypoint runs as root, fixes /app/data ownership, then su-exec → appuser
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

EXPOSE 3070

ENTRYPOINT ["/entrypoint.sh"]
CMD ["sh", "-c", "npx prisma db push --skip-generate && npm start"]
