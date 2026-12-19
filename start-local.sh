#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
(cd client && npm run build)
.venv/bin/python -m uvicorn ML.api.app:app --host 127.0.0.1 --port 8050 &
model=$!
trap 'kill "$model" 2>/dev/null || true' EXIT
(cd server && exec node server.js)
