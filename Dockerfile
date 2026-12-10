FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci

# Explicit maintenance image; never applies database changes at web startup.
FROM deps AS migrations
COPY prisma ./prisma
COPY scripts/database-preflight.cjs ./scripts/database-preflight.cjs
RUN npx prisma generate
ENTRYPOINT ["node", "scripts/database-preflight.cjs"]
CMD ["--check"]

# Payment reconciliation and email delivery run separately from the web server.
FROM deps AS paypal-worker
ENV NODE_ENV=production
COPY prisma ./prisma
COPY lib ./lib
COPY scripts/paypal-worker.ts ./scripts/paypal-worker.ts
COPY tsconfig.json ./tsconfig.json
RUN npx prisma generate
USER node
CMD ["npm", "run", "paypal:worker"]

FROM node:22-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
RUN mkdir -p /app/storage /app/public/uploads /app/backups /data/backups && chown -R nextjs:nodejs /app/storage /app/public/uploads /app/backups /data/backups
USER nextjs
EXPOSE 3000
ENV PORT=3000
CMD ["node", "server.js"]
