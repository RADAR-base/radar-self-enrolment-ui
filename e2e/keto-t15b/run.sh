#!/usr/bin/env bash
# Task 15b real-service tests. Needs Docker, Node >= 20 and built apps (npm run build:auth && npm run build:portal).
# Usage: ./run.sh [scenario]   (1 journey, 2 attacks, 3 outages, 4 delegate; none = all). Tears down what it starts.
set -u
cd "$(dirname "$0")"
docker compose -f compose.yml up -d --wait
for i in $(seq 1 60); do curl -sf http://127.0.0.1:47240/health/ready >/dev/null && curl -sf http://127.0.0.1:47243/health/ready >/dev/null && break; sleep 1; done
node run.mjs "$@"; status=$?
docker compose -f compose.yml down -v
exit $status
