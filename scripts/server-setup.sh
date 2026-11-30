#!/usr/bin/env bash
# Bulut sunucuda (Ubuntu 22.04 / 24.04) sistemi tek komutla canlıya alır.
# Azure for Students, DigitalOcean (GitHub Student Pack) veya herhangi bir Ubuntu VM'de çalışır.
#
#   git clone <depo> ~/photo-sharing-platform && cd ~/photo-sharing-platform
#   sudo bash scripts/server-setup.sh fotopaylasim.westeurope.cloudapp.azure.com admin@ornek.com
#
# Yaptıkları:
#   1) Docker ve Docker Compose kurar (yoksa)
#   2) RAM 6 GB'tan azsa 4 GB takas (swap) açar (yüz modeli ~1 GB RAM kullanır)
#   3) Güvenlik duvarında yalnızca 22, 80, 443 portlarını açar
#   4) .env dosyasını rastgele gizli değerlerle üretir (zaten varsa dokunmaz)
#   5) Sistemi derleyip başlatır; Caddy alan adı için Let's Encrypt HTTPS sertifikasını kendisi alır
#   6) Sağlık kontrolünü bekler ve yönetici bilgilerini bir kez yazdırır
set -euo pipefail

DOMAIN="${1:-}"
ADMIN_EMAIL="${2:-admin@ornek.com}"
if [ -z "$DOMAIN" ]; then
  echo "Kullanım: sudo bash scripts/server-setup.sh <alan-adı> [yönetici-e-postası]"
  echo "Örnek:    sudo bash scripts/server-setup.sh fotopaylasim.westeurope.cloudapp.azure.com admin@ornek.com"
  exit 1
fi
[ "$(id -u)" -eq 0 ] || { echo "sudo ile çalıştırın."; exit 1; }
cd "$(dirname "$0")/.."

echo "==> 1/6 Docker"
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker >/dev/null
docker compose version >/dev/null

echo "==> 2/6 Takas alanı"
MEM_MB=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
if [ "$MEM_MB" -lt 6000 ] && ! swapon --show | grep -q /swapfile; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> 3/6 Güvenlik duvarı"
if command -v ufw >/dev/null 2>&1; then
  ufw allow 22/tcp >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow 443/udp >/dev/null
  ufw --force enable >/dev/null
fi

echo "==> 4/6 Yapılandırma (.env)"
ADMIN_PASSWORD=""
if [ ! -f .env ]; then
  ADMIN_PASSWORD=$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-16)
  cp .env.example .env
  set_env() { sed -i "s|^$1=.*|$1=$2|" .env; }
  set_env DOMAIN "$DOMAIN"
  set_env PUBLIC_URL "https://$DOMAIN"
  set_env API_PUBLIC_URL "https://$DOMAIN"
  set_env JWT_SECRET "$(openssl rand -hex 48)"
  set_env POSTGRES_PASSWORD "$(openssl rand -hex 24)"
  set_env ADMIN_EMAIL "$ADMIN_EMAIL"
  set_env ADMIN_PASSWORD "$ADMIN_PASSWORD"
  # Gerçek kullanım: dosyalar sunucunun diskinde (sunucu Türkiye'deyse yurt dışı aktarım doğmaz),
  # misafir ödemeyi doğrudan fotoğrafçıya yapar. 'mock' kart istemeden "ödendi" saydığı için
  # canlı ortamda ASLA kullanılmaz. Şirket kurulana kadar ücretsiz pilot modu açıktır.
  set_env STORAGE_DRIVER local
  set_env PAYMENT_PROVIDER offline
  set_env PILOT_MODE 1
  # iyzico anahtarları ortam değişkeni olarak verildiyse gerçek ödeme sayfası kullanılır:
  #   sudo IYZICO_API_KEY=... IYZICO_SECRET_KEY=... bash scripts/server-setup.sh <alan-adı>
  # (canlı anahtarda IYZICO_BASE_URL=https://api.iyzipay.com de verin; yoksa sandbox kullanılır)
  if [ -n "${IYZICO_API_KEY:-}" ] && [ -n "${IYZICO_SECRET_KEY:-}" ]; then
    set_env PAYMENT_PROVIDER iyzico
    for k in IYZICO_API_KEY IYZICO_SECRET_KEY IYZICO_BASE_URL; do
      v="${!k:-}"; [ -z "$v" ] && continue
      grep -q "^$k=" .env && set_env "$k" "$v" || echo "$k=$v" >> .env
    done
  fi
  chmod 600 .env
else
  echo "    .env zaten var, değiştirilmedi."
fi

echo "==> 5/6 Derleme ve başlatma (ilk seferde 10-15 dakika sürebilir)"
docker compose up -d --build

echo "==> 6/6 Sağlık kontrolü bekleniyor"
for i in $(seq 1 180); do
  if docker compose exec -T api node -e "fetch('http://localhost:4000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    break
  fi
  [ "$i" -eq 180 ] && { echo "Sistem açılmadı. Loglar: docker compose logs --tail 100"; exit 1; }
  sleep 5
done

echo
echo "=================================================================="
echo " Canlı adres : https://$DOMAIN   (sertifika ilk istekte 1 dk sürebilir)"
echo " Sağlık      : https://$DOMAIN/api/health"
echo " API belgesi : https://$DOMAIN/api/docs"
if [ -n "$ADMIN_PASSWORD" ]; then
  echo " Yönetici    : $ADMIN_EMAIL / $ADMIN_PASSWORD"
  echo "               (bu şifre yalnızca şimdi gösterilir; .env dosyasında da yazılı)"
fi
echo "=================================================================="
