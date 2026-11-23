#!/usr/bin/env bash
# GitHub Codespaces açıldığında tüm sistemi kurar ve herkese açık bir bağlantı verir.
set -e
cd "$(dirname "$0")/.."

URL="http://localhost"
if [ -n "$CODESPACE_NAME" ]; then
  URL="https://${CODESPACE_NAME}-80.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
fi
# Özel alan adı: Codespaces "secret" olarak PUBLIC_DOMAIN ve CLOUDFLARE_TUNNEL_TOKEN tanımlıysa
# site o alan adından yayınlanır (bkz. docs/DOMAIN.md). QR kodları ve bağlantılar da bu adresi kullanır.
if [ -n "${PUBLIC_DOMAIN:-}" ]; then
  URL="https://${PUBLIC_DOMAIN}"
fi

if [ ! -f .env ]; then
  cp .env.local.example .env
  sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 32)|" .env
fi
# Adres her açılışta güncellenir (alan adı sonradan eklenirse de geçerli olsun)
sed -i "s#^PUBLIC_URL=.*#PUBLIC_URL=${URL}#; s#^API_PUBLIC_URL=.*#API_PUBLIC_URL=${URL}#" .env

# Docker servisinin açılmasını bekle
for _ in $(seq 1 30); do docker info >/dev/null 2>&1 && break; sleep 2; done

echo "Sistem derleniyor ve başlatılıyor (ilk seferde 10-15 dakika sürebilir)..."
docker compose up -d --build
if [ -n "${CLOUDFLARE_TUNNEL_TOKEN:-}" ]; then
  echo "Cloudflare Tunnel başlatılıyor (${PUBLIC_DOMAIN:-alan adı})..."
  docker compose --profile tunnel up -d tunnel
elif [ -n "$CODESPACE_NAME" ] && [ "${QUICK_TUNNEL:-1}" != "0" ]; then
  # Alan adı yoksa: GitHub uyarı sayfası olmadan açılan geçici adres (trycloudflare.com)
  echo "Geçici genel adres alınıyor (Cloudflare Quick Tunnel)..."
  docker compose --profile quicktunnel up -d --force-recreate quicktunnel
  QURL=""
  for _ in $(seq 1 60); do
    QURL=$(docker compose logs quicktunnel 2>/dev/null | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1 || true)
    [ -n "$QURL" ] && break
    sleep 2
  done
  if [ -n "$QURL" ]; then
    URL="$QURL"
    # QR kodları, bağlantılar ve imzalı dosya adresleri bu adresi kullansın
    sed -i "s#^PUBLIC_URL=.*#PUBLIC_URL=${URL}#; s#^API_PUBLIC_URL=.*#API_PUBLIC_URL=${URL}#" .env
    docker compose up -d api worker
    echo "$URL" > .public-url
  else
    echo "Geçici tünel adresi alınamadı; Codespaces adresi kullanılacak."
  fi
fi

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
