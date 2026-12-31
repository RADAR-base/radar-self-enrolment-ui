# Stage 1: Install dependencies
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
COPY apps/portal/package.json ./apps/portal/
COPY packages/shared/package.json ./packages/shared/
RUN npm ci --workspace=@radar/portal \
  && mkdir -p apps/portal/node_modules packages/shared/node_modules

# Stage 2: Build
FROM node:22-alpine AS builder
ENV ASSET_PREFIX="/_rse"
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/portal/node_modules ./apps/portal/node_modules
COPY --from=deps /app/packages/shared/node_modules ./packages/shared/node_modules
COPY packages/shared ./packages/shared
COPY apps/portal ./apps/portal
COPY tsconfig.base.json ./
RUN cd apps/portal && npm run build

# Stage 3: Production
FROM node:22-alpine AS runner
WORKDIR /app
RUN addgroup -g 1001 nextjs && adduser -D -u 1001 -G nextjs nextjs

COPY --from=builder /app/apps/portal/.next/standalone ./
COPY --from=builder /app/apps/portal/.next/static ./apps/portal/.next/static
COPY --from=builder /app/apps/portal/public ./apps/portal/public

RUN mkdir -p /app/apps/portal/.next/cache/images \
  && chown -R nextjs:nextjs /app

USER nextjs
EXPOSE 3000
CMD ["node", "apps/portal/server.js"]
