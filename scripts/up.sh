#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Criei .env a partir do exemplo. Edite DEFAULT_AUTHOR e DASHBOARD_PORT se precisar."
fi

mkdir -p data

# O container roda como usuário node (uid 1000). Garante permissão no bind mount.
if [ "$(id -u)" -eq 0 ]; then
  chown -R 1000:1000 data
else
  echo "Aviso: se o container não conseguir escrever em ./data, rode: sudo chown -R 1000:1000 data"
fi

docker build --network host -t sticker-bot:local .
docker compose up -d --no-build
docker compose ps

PORT_VALUE="$(grep -E '^DASHBOARD_PORT=' .env | cut -d= -f2 | tr -d '[:space:]')"
PORT_VALUE="${PORT_VALUE:-3210}"
IP_VALUE="$(hostname -I 2>/dev/null | awk '{print $1}')"
echo
echo "Painel: http://${IP_VALUE:-localhost}:${PORT_VALUE}/"
echo "Acompanhe os logs com: docker compose logs -f"
