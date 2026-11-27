#!/usr/bin/env bash
set -euo pipefail

# DEMO ONLY. This starts the existing Gateway against the local Ollama model.
# It must be invoked explicitly and does not alter any .env file.
script_dir="$(cd "$(dirname "$0")" && pwd)"
gateway_dir="$(cd "$script_dir/.." && pwd)"
gateway_port="${DEMO_GATEWAY_PORT:-3107}"
gateway_secret="${DEMO_GATEWAY_SECRET:-demo-student-v1-gateway-secret}"
ollama_url="${DEMO_OLLAMA_URL:-http://127.0.0.1:11434/v1/chat/completions}"
ollama_token="${DEMO_OLLAMA_TOKEN:-ollama-local-demo-token}"

HOST=127.0.0.1 PORT="$gateway_port" GATEWAY_SECRET="$gateway_secret" \
  DEMO_OLLAMA_URL="$ollama_url" DEMO_OLLAMA_TOKEN="$ollama_token" AI_GATEWAY_DEFAULT_MODEL_ALIAS=demo-student-v1 \
  AI_GATEWAY_MODEL_ROUTES='{"demo-student-v1":{"model":"gemma4:latest","endpointEnv":"DEMO_OLLAMA_URL","apiKeyEnv":"DEMO_OLLAMA_TOKEN"}}' \
  node "$gateway_dir/server.mjs"
