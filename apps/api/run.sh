#!/bin/sh
# Starts Postgres and object storage in Docker, then the API on 8150 with migrations applied.
# The first run copies .env.example to .env. Seed the test accounts with `pnpm seed`.
set -e
cd "$(dirname "$0")/../.."
if [ ! -f .env ]; then
    cp .env.example .env
    echo "Wrote .env from .env.example."
fi
docker compose up -d --wait postgres storage storage-init
exec pnpm --filter api dev
