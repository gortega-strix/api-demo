# Fase de compilación TypeScript: instala todo (incl. devDeps) y emite dist/
FROM node:26-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build \
 && npm prune --omit=dev

# Fase de ejecución productiva: solo dependencias prod, sin toolchain TS
FROM node:26-alpine AS runner
ENV NODE_ENV=production
WORKDIR /app
ARG GIT_SHA=dev
ARG BUILD_AT=unknown
ENV GIT_SHA=${GIT_SHA} BUILD_AT=${BUILD_AT} PORT=3000 DATABASE_PATH=/app/data/events.db
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY public ./public
RUN mkdir -p /app/data && addgroup -S app && adduser -S app -G app && chown -R app:app /app
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "dist/index.js"]
