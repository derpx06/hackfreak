#!/bin/sh
# On the server: starts the image `hackzy:new`. When that one does not answer, the version before it comes back.
set -u
cd "$(dirname "$0")"
up() { docker compose up -d --remove-orphans --wait --wait-timeout 120; }
docker image inspect hackzy:current >/dev/null 2>&1 && docker tag hackzy:current hackzy:previous
docker tag hackzy:new hackzy:current || exit 1
if up; then
  docker compose exec -T https caddy reload --config /etc/caddy/Caddyfile >/dev/null 2>&1
  docker image prune -f >/dev/null
  echo "The new version is live."
  exit 0
fi
docker compose logs --tail 40 web
docker image inspect hackzy:previous >/dev/null 2>&1 || { echo "It did not start, and there is no version before it." >&2; exit 1; }
docker tag hackzy:previous hackzy:current
up && echo "It did not start, so the version before it is back." >&2
exit 1
