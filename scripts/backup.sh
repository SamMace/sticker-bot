#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
STAMP="$(date +%F-%H%M%S)"
FILE="backup-${STAMP}.tar.gz"

tar -czf "$FILE" data
echo "Backup criado: $FILE"
echo "Guarde-o fora do servidor. Ele contém a sessão autenticada do WhatsApp."
