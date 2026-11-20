# 1) React uygulamasını derle
FROM node:22-slim AS build
WORKDIR /web
COPY web/package.json web/package-lock.json* ./
RUN npm ci || npm install
COPY web/ ./
RUN npm run build

# 2) Caddy: statik dosyaları sunar, /api isteklerini Node'a iletir, HTTPS'i otomatik alır
FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /web/dist /srv
