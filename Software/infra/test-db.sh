#!/bin/bash
# Base de datos de prueba aislada (puerto 14331). Uso: ./test-db.sh [up|down]
cd "$(dirname "$0")"
export SQL_NAME=bienestar-test DB_PORT=14331
docker compose -p bienestar-test down -v >/dev/null 2>&1
[ "$1" = "down" ] && exit 0
docker compose -p bienestar-test up -d && timeout 400 docker wait bienestar-test-init >/dev/null && docker logs bienestar-test-init 2>&1 | tail -3
