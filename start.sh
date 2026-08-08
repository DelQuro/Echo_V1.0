#!/usr/bin/env bash
# Quick local start script.
# Usage:
#   ./start.sh           # install (if needed) and start the production server
#   ./start.sh dev       # start the dev server instead
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "Installing dependencies..."
  npm ci --no-audit --no-fund
fi

if [ "${1:-}" = "dev" ]; then
  echo "Starting Echo in development mode on http://localhost:3000"
  exec npm run dev
fi

if [ ! -d .next ]; then
  echo "Building production bundle..."
  npm run build
fi

echo "Starting Echo in production mode on http://localhost:3000"
echo "Run the bridge in another terminal: node bridge.mjs --config"
exec npm start
