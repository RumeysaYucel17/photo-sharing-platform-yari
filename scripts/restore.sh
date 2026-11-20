#!/bin/sh
# Bir yedeği geri yükler. DİKKAT: mevcut veritabanının üzerine yazar.
#   sh scripts/restore.sh backups/daily/photoshare-20261120.sql.gz
#   sh scripts/restore.sh backups/manual/photoshare-20261120-0300.dump
set -e
cd "$(dirname "$0")/.."
FILE="$1"
[ -f "$FILE" ] || { echo "Kullanım: $0 <yedek dosyası>"; exit 1; }
printf "Veritabanı '%s' ile değiştirilecek. Devam? (evet/hayır) " "$FILE"
read -r ANSWER
[ "$ANSWER" = "evet" ] || { echo "İptal edildi."; exit 1; }

docker compose stop api worker
case "$FILE" in
  *.sql.gz) gunzip -c "$FILE" | docker compose exec -T db pg_restore -U photoshare -d photoshare --clean --if-exists --no-owner \
              || gunzip -c "$FILE" | docker compose exec -T db psql -U photoshare -d photoshare ;;
  *) docker compose exec -T db pg_restore -U photoshare -d photoshare --clean --if-exists --no-owner < "$FILE" ;;
esac
docker compose start api worker
echo "Geri yükleme tamamlandı."
