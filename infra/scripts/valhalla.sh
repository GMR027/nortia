#!/usr/bin/env bash
# Servicio de rutas Valhalla para Nortia.
# En simple: enciende el motor de rutas, espera a que esté listo y permite
# reconstruir los datos cuando cambie el extracto de OpenStreetMap.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

COMPOSE_FILE="$ROOT_DIR/infra/valhalla/docker-compose.yml"
CUSTOM_DIR="$ROOT_DIR/infra/valhalla/custom_files"
CONFIG_TEMPLATE="$ROOT_DIR/infra/valhalla/valhalla.json"
CONFIG_FILE="$CUSTOM_DIR/valhalla.json"
CONTAINER="nortia-valhalla"
URL="http://localhost:8002"

# Los tiles se escriben con el usuario del equipo, no con root.
export NORTIA_UID="${NORTIA_UID:-$(id -u)}"
export NORTIA_GID="${NORTIA_GID:-$(id -g)}"

say() { printf '%s\n' "$*"; }
fail() { printf '❌ %s\n' "$*" >&2; exit 1; }

require_tools() {
  command -v docker >/dev/null 2>&1 ||
    fail "No encontré Docker. Enciéndelo y vuelve a intentar."
  command -v curl >/dev/null 2>&1 ||
    fail "No encontré 'curl'. En Ubuntu/Debian: sudo apt install curl"
}

compose() {
  docker compose -f "$COMPOSE_FILE" "$@"
}

prepare_files() {
  mkdir -p "$CUSTOM_DIR"
  touch "$CUSTOM_DIR/.gitkeep"

  if [ -f "$CONFIG_TEMPLATE" ] && [ ! -f "$CONFIG_FILE" ]; then
    cp "$CONFIG_TEMPLATE" "$CONFIG_FILE"
    say "✅ Copié la configuración de Valhalla."
  fi
}

container_running() {
  local state
  state="$(docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null || true)"
  [ "$state" = "true" ]
}

wait_for_service() {
  local attempts=120
  local i
  say "⏳ Esperando a Valhalla (la primera vez descarga y construye los tiles)…"

  for ((i = 1; i <= attempts; i++)); do
    if curl -fsS "$URL/status" >/dev/null 2>&1; then
      say "✅ Valhalla está listo en $URL."
      return 0
    fi

    if docker inspect "$CONTAINER" >/dev/null 2>&1 && ! container_running; then
      say "❌ El contenedor se detuvo. Últimos logs:"
      compose logs --tail=100 || true
      exit 1
    fi

    sleep 5
  done

  say "❌ Valhalla no respondió en 10 minutos. Últimos logs:"
  compose logs --tail=100 || true
  exit 1
}

up() {
  require_tools
  prepare_files
  compose up -d
  wait_for_service
}

down() {
  require_tools
  compose down
}

logs() {
  require_tools
  compose logs -f --tail=100
}

status() {
  require_tools
  curl -fsS "$URL/status"
  printf '\n'
}

rebuild() {
  require_tools
  prepare_files

  if ! compgen -G "$CUSTOM_DIR/*.osm.pbf" >/dev/null; then
    fail "No hay ningún extracto .osm.pbf. Corre primero: pnpm valhalla:up"
  fi

  say "🧹 Borrando tiles para reconstruir desde el extracto…"
  rm -rf \
    "$CUSTOM_DIR/valhalla_tiles" \
    "$CUSTOM_DIR/valhalla_tiles.tar" \
    "$CUSTOM_DIR/file_hashes.txt"

  compose up -d --force-recreate
  wait_for_service
}

reset() {
  require_tools

  if [[ " $* " != *" --yes "* ]]; then
    fail "Esto borra el extracto y los tiles. Usa: pnpm valhalla:reset -- --yes"
  fi

  compose down
  if [ -d "$CUSTOM_DIR" ]; then
    find "$CUSTOM_DIR" -mindepth 1 -maxdepth 1 ! -name '.gitkeep' -exec rm -rf {} +
  fi
  say "✅ Datos de Valhalla borrados. La próxima vez se descargan de nuevo."
}

case "${1:-}" in
  up) up ;;
  down) down ;;
  logs) logs ;;
  status) status ;;
  rebuild) rebuild ;;
  reset)
    shift
    reset "$@"
    ;;
  *)
    fail "Uso: $0 {up|down|logs|status|rebuild|reset}"
    ;;
esac
