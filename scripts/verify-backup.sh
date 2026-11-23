#!/bin/sh
# Yedeğin gerçekten geri yüklenebilir olduğunu doğrular (EXT-02). CI'da uçtan uca testten sonra çalışır.
#   1) Çalışan veritabanından yedek alır (backup-now.sh)
#   2) Yedeği boş bir test veritabanına geri yükler
#   3) 14 tablonun ve satır sayılarının kaynakla aynı olduğunu kontrol eder
set -e
cd "$(dirname "$0")/.."
sh scripts/backup-now.sh
FILE=$(ls -t backups/manual/*.dump | head -1)
[ -s "$FILE" ] || { echo "Yedek dosyası boş: $FILE"; exit 1; }

PSQL="docker compose exec -T db psql -U photoshare -v ON_ERROR_STOP=1 -tA"
$PSQL -d photoshare -c "DROP DATABASE IF EXISTS restore_check" >/dev/null
$PSQL -d photoshare -c "CREATE DATABASE restore_check" >/dev/null
docker compose exec -T db pg_restore -U photoshare -d restore_check --no-owner < "$FILE"

TABLES="subscription_plans users events photos faces guest_sessions retake_requests orders order_items payments album_selections downloads customers customer_events"
for t in $TABLES; do
  a=$($PSQL -d photoshare -c "SELECT count(*) FROM $t")
  b=$($PSQL -d restore_check -c "SELECT count(*) FROM $t")
  [ "$a" = "$b" ] || { echo "Tablo $t farklı: kaynak $a, yedek $b"; exit 1; }
  echo "  $t: $a satır ✓"
done
$PSQL -d photoshare -c "DROP DATABASE restore_check" >/dev/null
echo "Yedek doğrulandı: $FILE"
