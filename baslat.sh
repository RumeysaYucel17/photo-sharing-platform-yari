#!/bin/sh
# Tek komutla tüm sistemi açar (Docker Desktop açık olmalı):  sh baslat.sh
set -e
cd "$(dirname "$0")"
[ -f .env ] || cp .env.local.example .env
echo "Sistem derleniyor ve başlatılıyor (ilk seferde 5-10 dakika sürebilir)..."
docker compose up -d --build
printf "Hazır olması bekleniyor"
i=0
until curl -fsS http://localhost/api/health >/dev/null 2>&1; do
  i=$((i + 1)); [ $i -gt 180 ] && { echo; echo "Açılmadı. Loglar: docker compose logs"; exit 1; }
  printf "."; sleep 5
done
echo
echo "Hazır:  http://localhost"
echo "Yönetici girişi: admin@ornek.com / yonetici123"
echo "Durdurmak için:  docker compose down"
