#!/bin/sh
# Elle anlık yedek alır (otomatik günlük yedek "backup" servisi tarafından alınır).
#   sh scripts/backup-now.sh
set -e
cd "$(dirname "$0")/.."
mkdir -p backups/manual
FILE="backups/manual/photoshare-$(date +%Y%m%d-%H%M%S).dump"
docker compose exec -T db pg_dump -U photoshare -d photoshare --format=custom --compress=9 > "$FILE"
echo "Yedek alındı: $FILE ($(du -h "$FILE" | cut -f1))"
