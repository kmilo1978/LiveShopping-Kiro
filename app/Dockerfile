# Imagen de LiveShopping: compila el panel y ejecuta la API + el panel desde un mismo puerto (3001).
# No lleva secretos: AUTH_SECRET, AI_KEYS_SECRET y las contraseñas llegan en tiempo de ejecución (docker compose).

# ---- Etapa 1: compilar el panel (incluye dependencias de desarrollo)
FROM node:24-alpine AS build
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.33.2 --activate
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm run build

# ---- Etapa 2: solo lo necesario para ejecutar
FROM node:24-alpine
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.33.2 --activate
ENV NODE_ENV=production \
    SERVE_STATIC=true \
    API_PORT=3001
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod && pnpm store prune
COPY server ./server
COPY --from=build /app/dist ./dist
RUN chown -R node:node /app
USER node
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3001/api/health >/dev/null 2>&1 || exit 1
# Al arrancar: aplica migraciones pendientes, asegura la tienda demo (si DEMO_MODE=true) y levanta el servidor.
CMD ["sh", "-c", "node server/db/migrate.mjs up && node server/db/seed.mjs && node server/index.mjs"]
