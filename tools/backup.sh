#!/bin/sh
# A locked copy of the whole live database, on this computer. Needs Docker running, and LIVE_MONGODB_URI and BACKUP_PASSWORD in .env.
#   npm run backup                           writes backups/hackzy-DATE.gz.gpg
#   npm run backup -- restore FILE           puts FILE back into the live database, replacing what is there
set -eu
umask 077
: "${LIVE_MONGODB_URI:?is missing in .env}" "${BACKUP_PASSWORD:?is missing in .env}"
mkdir -p backups
KEEP="$(mktemp -d)"
trap 'rm -rf "$KEEP"' EXIT
# through files and the environment, so that neither secret shows in the list of running programs
printf 'uri: "%s"\n' "$LIVE_MONGODB_URI" > "$KEEP/config.yaml"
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
ls -l "$FILE"
