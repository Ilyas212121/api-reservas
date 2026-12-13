# ---- Etapa 1: compilar TypeScript ----
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY scripts ./scripts
COPY src ./src
RUN npm run build && npm prune --omit=dev

# ---- Etapa 2: compilar la web ----
FROM node:22-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web ./
RUN npm run build

# ---- Etapa 3: imagen final, solo con lo necesario para ejecutar ----
FROM node:22-slim
ENV NODE_ENV=production
ENV WEB_DIR=/app/public
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=web /web/dist ./public
COPY package.json ./
COPY docker-entrypoint.sh ./
RUN chmod +x docker-entrypoint.sh
# No se ejecuta como root
USER node
EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
