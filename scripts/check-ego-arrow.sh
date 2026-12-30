#!/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
{
  printf 'const modulePath=%s;\n' "$(node -p 'JSON.stringify(process.argv[1])' "$ROOT/scripts/ego-page-arrow.mjs")"
  cat "$ROOT/scripts/check-ego-arrow.mjs"
} | ego-browser nodejs
