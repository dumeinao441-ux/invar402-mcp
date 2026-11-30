#!/usr/bin/env bash
# Run every package test. Live free-route smoke is included unless INVAR402_LIVE=0.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "== invar402-mcp =="
node test/test.mjs

echo "== invar402-mcp official SDK stdio interop =="
node test/stdio-sdk-interop.mjs

echo "== invar402-mcp npm pack + npx =="
node test/pack-npx.mjs

echo "== invar402-mcp Docker/Podman stdio =="
node test/docker-stdio.mjs

echo "== invar402-client =="
node packages/client/test/test.mjs

echo "== invar402-agentkit =="
(cd packages/agentkit && npm test)

echo "== langchain-invar402 (JS) =="
(cd packages/langchain-js && npm test)

echo "== invar402-ai-sdk =="
(cd packages/ai-sdk && npm test)

echo "== langchain-invar402 (Python) =="
(cd packages/langchain-py && (test -x .venv/bin/pytest && .venv/bin/pytest -q || python3 -m pytest -q))

echo "== invar402-agentkit (Python) =="
(cd packages/agentkit-py && (test -x .venv/bin/pytest && .venv/bin/pytest -q || python3 -m pytest -q))

if [ "${INVAR402_LIVE:-1}" != "0" ]; then
  echo "== live free-route smoke =="
  node packages/client/test/live-smoke.mjs
fi

echo "All tests passed."
