#!/usr/bin/env bash
# Prepara la configuración local de Nortia: crea .env, genera secretos y
# comprueba que Docker esté disponible. Se puede correr varias veces.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

ENV_FILE="$ROOT_DIR/.env"
EXAMPLE_FILE="$ROOT_DIR/.env.example"

say() { printf '%s\n' "$*"; }
warn() { printf '⚠️  %s\n' "$*" >&2; }
fail() { printf '❌ %s\n' "$*" >&2; exit 1; }

if ! command -v openssl >/dev/null 2>&1; then
  fail "Falta 'openssl'. En Ubuntu/Debian se instala con: sudo apt install openssl"
fi

if [ ! -f "$EXAMPLE_FILE" ]; then
  fail "No encuentro .env.example. ¿Estás dentro del proyecto Nortia?"
fi

say ""
say "Nortia · preparación local"
say "──────────────────────────"

CREATED_ENV=0
if [ ! -f "$ENV_FILE" ]; then
  cp "$EXAMPLE_FILE" "$ENV_FILE"
  CREATED_ENV=1
  say "✅ Creé .env a partir de .env.example."
else
  say "ℹ️  Ya existe .env. Lo completo sin borrar lo que ya tienes."
fi

get_env() {
  local key="$1"
  awk -v k="$key" 'index($0, k "=") == 1 { sub("^" k "=", ""); print; exit }' "$ENV_FILE"
}

set_env() {
  local key="$1"
  local value="$2"
  local tmp
  tmp="$(mktemp)"
  awk -v k="$key" -v v="$value" '
    BEGIN { found = 0 }
    index($0, k "=") == 1 { print k "=" v; found = 1; next }
    { print }
    END { if (!found) print k "=" v }
  ' "$ENV_FILE" >"$tmp"
  mv "$tmp" "$ENV_FILE"
}

is_empty() {
  case "$1" in
    "" | changeme | "tu-clave-aqui" | "cambia-esto") return 0 ;;
    *) return 1 ;;
  esac
}

random_hex() {
  openssl rand -hex "${1:-32}"
}

base64url() {
  openssl base64 -A | tr '+/' '-_' | tr -d '='
}

make_jwt() {
  local role="$1"
  local iat exp header payload signature
  iat="$(date +%s)"
  exp="$((iat + 315360000))"
  header="$(printf '%s' '{"alg":"HS256","typ":"JWT"}' | base64url)"
  payload="$(printf '{"role":"%s","iss":"supabase","iat":%s,"exp":%s}' "$role" "$iat" "$exp" | base64url)"
  signature="$(printf '%s.%s' "$header" "$payload" | openssl dgst -sha256 -hmac "$JWT_SECRET" -binary | base64url)"
  printf '%s.%s.%s' "$header" "$payload" "$signature"
}

# Puerto de Studio / API. Se puede cambiar en .env.
PORT="$(get_env KONG_HTTP_PORT)"
if ! printf '%s' "$PORT" | grep -Eq '^[0-9]{2,5}$'; then
  PORT="8010"
  set_env KONG_HTTP_PORT "$PORT"
fi
BASE_URL="http://localhost:${PORT}"

GENERATED=()

# Contraseña de Postgres.
POSTGRES_PASSWORD="$(get_env POSTGRES_PASSWORD)"
if is_empty "$POSTGRES_PASSWORD"; then
  POSTGRES_PASSWORD="$(random_hex 24)"
  set_env POSTGRES_PASSWORD "$POSTGRES_PASSWORD"
  GENERATED+=("contraseña de Postgres")
fi

# Llave con la que Supabase firma los accesos.
JWT_SECRET="$(get_env JWT_SECRET)"
if is_empty "$JWT_SECRET"; then
  JWT_SECRET="$(random_hex 32)"
  set_env JWT_SECRET "$JWT_SECRET"
  # Si cambia la llave, las llaves viejas dejan de servir.
  set_env ANON_KEY ""
  set_env SERVICE_ROLE_KEY ""
  GENERATED+=("llave JWT")
fi

# Llaves públicas (anon) y privadas (service_role).
ANON_KEY="$(get_env ANON_KEY)"
if is_empty "$ANON_KEY"; then
  ANON_KEY="$(make_jwt anon)"
  set_env ANON_KEY "$ANON_KEY"
  GENERATED+=("llave pública anon")
fi

SERVICE_ROLE_KEY="$(get_env SERVICE_ROLE_KEY)"
if is_empty "$SERVICE_ROLE_KEY"; then
  SERVICE_ROLE_KEY="$(make_jwt service_role)"
  set_env SERVICE_ROLE_KEY "$SERVICE_ROLE_KEY"
  GENERATED+=("llave privada service_role")
fi

# Claves para firmar las notificaciones push del navegador.
VAPID_PUBLIC_KEY="$(get_env VAPID_PUBLIC_KEY)"
VAPID_PRIVATE_KEY="$(get_env VAPID_PRIVATE_KEY)"
if is_empty "$VAPID_PUBLIC_KEY" || is_empty "$VAPID_PRIVATE_KEY"; then
  if ! command -v node >/dev/null 2>&1; then
    warn "No encontré Node; no pude generar las claves VAPID."
  else
    VAPID_OUTPUT="$(node "$ROOT_DIR/infra/scripts/vapid-keys.mjs")"
    VAPID_PUBLIC_KEY="$(printf '%s\n' "$VAPID_OUTPUT" | awk -F= '/^VAPID_PUBLIC_KEY=/{sub(/^VAPID_PUBLIC_KEY=/, ""); print; exit}')"
    VAPID_PRIVATE_KEY="$(printf '%s\n' "$VAPID_OUTPUT" | awk -F= '/^VAPID_PRIVATE_KEY=/{sub(/^VAPID_PRIVATE_KEY=/, ""); print; exit}')"
    set_env VAPID_PUBLIC_KEY "$VAPID_PUBLIC_KEY"
    set_env VAPID_PRIVATE_KEY "$VAPID_PRIVATE_KEY"
    GENERATED+=("claves VAPID para push")
  fi
fi

if [ -n "$VAPID_PUBLIC_KEY" ]; then
  set_env VITE_VAPID_PUBLIC_KEY "$VAPID_PUBLIC_KEY"
fi

if [ -z "$(get_env VAPID_SUBJECT)" ]; then
  set_env VAPID_SUBJECT "mailto:no-reply@nortia.local"
fi

# Acceso a Supabase Studio.
DASHBOARD_PASSWORD="$(get_env DASHBOARD_PASSWORD)"
if is_empty "$DASHBOARD_PASSWORD"; then
  DASHBOARD_PASSWORD="$(random_hex 10)"
  set_env DASHBOARD_PASSWORD "$DASHBOARD_PASSWORD"
  GENERATED+=("contraseña de Supabase Studio")
fi

# Secretos internos de los servicios.
for KEY in PG_META_CRYPTO_KEY SECRET_KEY_BASE REALTIME_RELEASE_COOKIE S3_PROTOCOL_ACCESS_KEY_SECRET DELETION_HASH_SECRET LEGAL_IP_SALT; do
  VALUE="$(get_env "$KEY")"
  if is_empty "$VALUE"; then
    set_env "$KEY" "$(random_hex 32)"
    GENERATED+=("secreto interno ${KEY}")
  fi
done

# Direcciones que deben coincidir con el puerto elegido.
set_env API_EXTERNAL_URL "$BASE_URL"
set_env SUPABASE_PUBLIC_URL "$BASE_URL"
set_env SUPABASE_URL "$BASE_URL"
set_env VITE_API_URL "$BASE_URL"
set_env VITE_SUPABASE_URL "$BASE_URL"
set_env VITE_SUPABASE_ANON_KEY "$ANON_KEY"
set_env SUPABASE_ANON_KEY "$ANON_KEY"
set_env SUPABASE_SERVICE_ROLE_KEY "$SERVICE_ROLE_KEY"

if [ -z "$(get_env SITE_URL)" ]; then
  set_env SITE_URL "http://localhost:5173"
fi
if [ -z "$(get_env POSTGRES_HOST)" ]; then
  set_env POSTGRES_HOST "db"
fi

chmod 600 "$ENV_FILE"

say ""
if [ "$CREATED_ENV" -eq 1 ]; then
  say "📄 Archivo .env creado (no se sube a Git)."
fi
if [ "${#GENERATED[@]}" -gt 0 ]; then
  say "🔐 Secretos generados:"
  for ITEM in "${GENERATED[@]}"; do
    say "   · ${ITEM}"
  done
else
  say "🔐 Los secretos ya estaban completos; no cambié nada."
fi

say ""
say "📌 Supabase Studio: ${BASE_URL}"
say "   Usuario:     $(get_env DASHBOARD_USERNAME)"
say "   Contraseña:  $(get_env DASHBOARD_PASSWORD)  (también está en .env)"
say ""
say "🛰️  Stitch: pega tu clave en .env como STITCH_API_KEY=..."
say "   La app NO lee esa clave cuando está funcionando."
say ""

if command -v docker >/dev/null 2>&1; then
  if docker info >/dev/null 2>&1; then
    say "✅ Docker está encendido."
  else
    warn "Docker está instalado, pero no responde. Prueba: sudo systemctl start docker"
  fi
  if docker compose version >/dev/null 2>&1; then
    say "✅ Docker Compose está disponible."
  else
    warn "No encontré 'docker compose'. Actualiza Docker a una versión reciente."
  fi
else
  warn "No encontré Docker. Instálalo antes de levantar Supabase: https://docs.docker.com/engine/install/"
fi

say ""
say "Listo. Abre ${BASE_URL} para ver Supabase Studio."
say ""
say "Siguiente paso:"
say "   pnpm supabase:up"
say "   (la primera vez descarga las imágenes y puede tardar unos minutos)"
say ""
say "Después, para ver la app:"
say "   pnpm dev"
say "   → http://localhost:5173"
say ""
