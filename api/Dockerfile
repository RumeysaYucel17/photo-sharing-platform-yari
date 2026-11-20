# Derleme bağlamı: proje kökü (docker-compose.yml içinde context: .)
FROM node:22-slim

# Filigran yazısı için yazı tipi (Türkçe karakterler dahil)
RUN apt-get update && apt-get install -y --no-install-recommends fonts-dejavu-core && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY api/package.json api/package-lock.json* ./
RUN npm ci --omit=dev || npm install --omit=dev
COPY api/src ./src
COPY db ./db

ENV NODE_ENV=production
EXPOSE 4000
CMD ["node", "src/server.js"]
