#!/usr/bin/env bash
# Real-service checks for task 15b on the auth/portal split. Needs Docker, python3, Node >= 22
# and built apps (npm run build:auth && npm run build:portal). Tears down what it starts.
set -u
cd "$(dirname "$0")"
docker compose -f compose.yml up -d --wait
for i in $(seq 1 60); do curl -sf http://127.0.0.1:47150/health/ready >/dev/null && curl -sf http://127.0.0.1:47153/health/ready >/dev/null && break; sleep 1; done
node run.mjs; status=$?
docker compose -f compose.yml down -v
exit $status
