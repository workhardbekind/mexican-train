# ─── Stage 1: Dependencies ────────────────────────────────────────────────────
FROM node:20-alpine AS deps
WORKDIR /app

# Install OS deps needed for Prisma (openssl) and native modules
RUN apk add --no-cache libc6-compat openssl

COPY package*.json ./
COPY prisma ./prisma/

# Install all deps (including devDependencies needed for build)
RUN npm ci


# ─── Stage 2: Build ───────────────────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Generate Prisma client for the target platform
RUN npx prisma generate

# Build Next.js
RUN npm run build


# ─── Stage 3: Production runtime ──────────────────────────────────────────────
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3070
ENV HOST=0.0.0.0

RUN apk add --no-cache openssl

# Create non-root user
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 appuser

# Copy only what's needed to run
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/src ./src
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/tsconfig.json ./tsconfig.json

# Database volume mount point
RUN mkdir -p /app/data && chown appuser:nodejs /app/data

USER appuser

# Initialize DB and start server
# DB_PATH can be overridden via -e or docker-compose
ENV DATABASE_URL="file:./data/mexican-train.db"

EXPOSE 3070

# Run db:push on first start, then launch the server
CMD ["sh", "-c", "npx prisma db push --skip-generate && npm start"]
