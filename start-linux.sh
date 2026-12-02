#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo 'Instale Node.js LTS e npm antes de iniciar.' >&2; exit 1
fi
case "${1:-cdn}" in
  cdn) exec npm run cdn ;;
  dev) if [[ ! -f node_modules/vite/bin/vite.js ]]; then npm install; fi; exec npm run dev ;;
  *) echo 'Uso: bash start-linux.sh [cdn|dev]' >&2; exit 2 ;;
esac
