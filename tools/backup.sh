#!/bin/sh
# A locked copy of the whole database. Needs MONGODB_URI and BACKUP_PASSWORD; with BACKUP_BUCKET it is also sent to that S3 bucket.
#   sh tools/backup.sh                       writes backups/hackzy-DATE.gz.gpg
#   sh tools/backup.sh restore FILE          puts FILE into the database MONGODB_URI names, replacing what is there
set -eu
umask 077
: "${MONGODB_URI:?}" "${BACKUP_PASSWORD:?}"
mkdir -p backups
KEEP="$(mktemp -d)"
trap 'rm -rf "$KEEP"' EXIT
# through files and the environment, so that neither secret shows in the list of running programs
printf 'uri: "%s"\n' "$MONGODB_URI" > "$KEEP/config.yaml"
printf '%s' "$BACKUP_PASSWORD" > "$KEEP/password"
lock() { gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$KEEP/password" "$@"; }
mongo() { docker run --rm -i --network host --user "$(id -u)" -v "$KEEP:/keep:ro" --entrypoint "$1" mongo:8 --config /keep/config.yaml --gzip --archive $2; }
if [ "${1:-}" = restore ]; then
  lock --decrypt "$2" > "$KEEP/dump"
  mongo mongorestore --drop < "$KEEP/dump"
  exit
fi
FILE="backups/hackzy-$(date -u +%F-%H%M).gz.gpg"
mongo mongodump "" > "$KEEP/dump"
[ "$(wc -c < "$KEEP/dump")" -gt 1000 ] || { echo "The copy is empty, so it was not kept." >&2; exit 1; }
lock --symmetric --cipher-algo AES256 -o "$FILE" "$KEEP/dump"
[ -z "${BACKUP_BUCKET:-}" ] || aws s3 cp --only-show-errors "$FILE" "s3://$BACKUP_BUCKET/"
ls -l "$FILE"
