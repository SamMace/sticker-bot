#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
docker build --network host -t sticker-bot:local .
docker compose up -d --no-build
docker compose ps
docker image prune -f
echo "Atualizado."
