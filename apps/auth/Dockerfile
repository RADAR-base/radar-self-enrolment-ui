# Stage 1: Install dependencies
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
COPY apps/auth/package.json ./apps/auth/
COPY packages/shared/package.json ./packages/shared/
RUN npm ci --workspace=@radar/auth \
  && mkdir -p apps/auth/node_modules packages/shared/node_modules

# Stage 2: Build
FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/auth/node_modules ./apps/auth/node_modules
COPY --from=deps /app/packages/shared/node_modules ./packages/shared/node_modules
COPY packages/shared ./packages/shared
COPY apps/auth ./apps/auth
COPY tsconfig.base.json ./
# Asset URL prefix, baked in at build time. Independent of the base path (like the
# portal's /_rse) so one image works for any BASEPATH; the ingress routes it to this app.
ARG ASSET_PREFIX=/_rse_auth
ENV ASSET_PREFIX=$ASSET_PREFIX
RUN cd apps/auth && npm run build

# Stage 3: Production
FROM node:22-alpine AS runner
# The middleware strips this prefix from asset requests at runtime
ARG ASSET_PREFIX=/_rse_auth
ENV ASSET_PREFIX=$ASSET_PREFIX
WORKDIR /app
RUN addgroup -g 1001 nextjs && adduser -D -u 1001 -G nextjs nextjs

COPY --from=builder /app/apps/auth/.next/standalone ./
COPY --from=builder /app/apps/auth/.next/static ./apps/auth/.next/static
COPY --from=builder /app/apps/auth/public ./apps/auth/public

RUN mkdir -p /app/apps/auth/.next/cache/images \
  && chown -R nextjs:nextjs /app

USER nextjs
EXPOSE 3001
CMD ["node", "apps/auth/server.js"]
