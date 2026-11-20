#!/usr/bin/env bash
# GitHub Codespaces açıldığında tüm sistemi kurar ve herkese açık bir bağlantı verir.
set -e
cd "$(dirname "$0")/.."

URL="http://localhost"
if [ -n "$CODESPACE_NAME" ]; then
  URL="https://${CODESPACE_NAME}-80.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
fi

if [ ! -f .env ]; then
  cp .env.local.example .env
  sed -i "s#^PUBLIC_URL=.*#PUBLIC_URL=${URL}#; s#^API_PUBLIC_URL=.*#API_PUBLIC_URL=${URL}#" .env
  sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 32)|" .env
fi

# Docker servisinin açılmasını bekle
for _ in $(seq 1 30); do docker info >/dev/null 2>&1 && break; sleep 2; done

echo "Sistem derleniyor ve başlatılıyor (ilk seferde 10-15 dakika sürebilir)..."
docker compose up -d --build

for _ in $(seq 1 180); do
  curl -fsS http://localhost/api/health >/dev/null 2>&1 && break
  sleep 5
done

# Bağlantıyı GitHub hesabı olmayanlar da (ör. hoca) açabilsin
if [ -n "$CODESPACE_NAME" ]; then
  gh codespace ports visibility 80:public -c "$CODESPACE_NAME" >/dev/null 2>&1 || true
fi

echo
echo "=============================================================="
echo " Hazır: ${URL}"
echo " Yönetici girişi: admin@ornek.com / yonetici123"
echo "=============================================================="
