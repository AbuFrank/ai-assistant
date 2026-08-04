#!/usr/bin/env bash
# Verifies every model Ollama has pulled actually loads and generates — per
# the README's own warning, "listed" (ollama list) isn't the same as
# "loadable" (a model can fail to load even though it shows up in the UI
# dropdown, e.g. an architecture too new for the running Ollama version).
#
# This does NOT find the largest context that fits in VRAM — it's a fast
# pass/fail check at a small num_ctx. Re-run after pulling new models or
# upgrading the ollama_assistant image.
#
# Usage: ./scripts/check-models.sh [num_ctx]
#   num_ctx defaults to 2048.
set -euo pipefail

OLLAMA_URL="${OLLAMA_URL:-http://localhost:11435}"
NUM_CTX="${1:-2048}"
CONTAINER="${OLLAMA_CONTAINER:-ollama_assistant}"

mapfile -t MODELS < <(docker exec "$CONTAINER" ollama list | tail -n +2 | awk '{print $1}')

echo "Checking ${#MODELS[@]} models against $OLLAMA_URL (num_ctx=$NUM_CTX)..."
echo

for MODEL in "${MODELS[@]}"; do
  RESP=$(timeout 150 curl -s -w "\nHTTP_CODE:%{http_code}" -X POST "$OLLAMA_URL/api/chat" \
    -H "Content-Type: application/json" \
    -d "{\"model\":\"${MODEL}\",\"messages\":[{\"role\":\"user\",\"content\":\"Say OK.\"}],\"stream\":false,\"options\":{\"num_ctx\":${NUM_CTX}}}")
  CODE=$(echo "$RESP" | grep -o "HTTP_CODE:[0-9]*" | cut -d: -f2)
  BODY=$(echo "$RESP" | sed '/HTTP_CODE:/d')

  if [ "$CODE" = "200" ]; then
    PS_LINE=$(docker exec "$CONTAINER" ollama ps | tail -n +2 | grep -F "$MODEL" || true)
    echo "OK   | ${MODEL} | ${PS_LINE}"
  else
    echo "FAIL | ${MODEL} | http=${CODE} | $(echo "$BODY" | head -c 200)"
  fi
done
