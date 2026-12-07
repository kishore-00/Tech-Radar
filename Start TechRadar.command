#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Install Node.js 24.6 or newer from https://nodejs.org, then run this launcher again."
  exit 1
fi
export HOST=127.0.0.1
echo "Open http://127.0.0.1:${PORT:-3000} after the server starts. Press Ctrl+C to stop."
exec node --use-env-proxy server.js
