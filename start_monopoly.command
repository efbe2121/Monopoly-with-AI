#!/bin/bash
cd "$(dirname "$0")"
PORT=8765

# Stop any stale server on the same port to avoid socket conflicts
lsof -ti tcp:$PORT | xargs kill -9 2>/dev/null || true

echo "Starting Monopoly Prime server at http://0.0.0.0:$PORT/index.html"
(sleep 1) &
python3 server.py $PORT
