#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v wslpath >/dev/null 2>&1; then
  echo "wslpath no está disponible; usa INICIAR.bat desde Windows." >&2
  exit 1
fi

RUTA_WIN="$(wslpath -w "$(pwd)")"
echo "Iniciando Controles en http://localhost:3000 ..."
exec cmd.exe /c "pushd $RUTA_WIN && node server.js"
