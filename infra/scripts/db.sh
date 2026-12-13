#!/usr/bin/env bash
# Manejo de la base de datos de Nortia en el Docker local.
# En simple: aplica las migraciones, revisa el esquema y permite empezar de cero.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

ENV_FILE="$ROOT_DIR/.env"
MIGRATIONS_DIR="$ROOT_DIR/infra/supabase/migrations"
DB_CONTAINER="nortia-db"

say() { printf '%s\n' "$*"; }
fail() { printf '❌ %s\n' "$*" >&2; exit 1; }

get_env() {
  local key="$1"
  awk -v k="$key" 'index($0, k "=") == 1 { sub("^" k "=", ""); print; exit }' "$ENV_FILE"
}

if [ ! -f "$ENV_FILE" ]; then
  fail "No encuentro .env. Corre primero: pnpm run setup"
fi

DB_NAME="$(get_env POSTGRES_DB)"
DB_NAME="${DB_NAME:-postgres}"

require_container() {
  if ! command -v docker >/dev/null 2>&1; then
    fail "No encontré Docker. Enciéndelo y vuelve a intentar."
  fi

  local running
  running="$(docker inspect -f '{{.State.Running}}' "$DB_CONTAINER" 2>/dev/null || true)"
  if [ "$running" != "true" ]; then
    fail "La base no está encendida. Corre: pnpm supabase:up"
  fi
}

psql_as() {
  local user="$1"
  shift
  docker exec -i "$DB_CONTAINER" psql -U "$user" -d "$DB_NAME" -v ON_ERROR_STOP=1 "$@"
}

ensure_history() {
  psql_as postgres <<'SQL'
create table if not exists public.schema_migrations (
  version text primary key,
  applied_at timestamptz not null default now()
);
revoke all on public.schema_migrations from anon, authenticated;
SQL
}

setup_push_secret() {
  local service_key
  service_key="$(get_env SERVICE_ROLE_KEY)"

  if [ -z "$service_key" ]; then
    say "↷ Sin SERVICE_ROLE_KEY; se omite el secreto de push."
    return 0
  fi

  say "▶ Configurando el secreto interno de push…"
  psql_as postgres -v service_key="$service_key" <<'SQL'
select vault.update_secret(
  (select id from vault.secrets where name = 'nortia_service_role_key'),
  :'service_key'
)
where exists (
  select 1 from vault.secrets where name = 'nortia_service_role_key'
);

select vault.create_secret(
  :'service_key',
  'nortia_service_role_key',
  'Llave interna para que la base pueda pedir el envío de avisos push.'
)
where not exists (
  select 1 from vault.secrets where name = 'nortia_service_role_key'
);
SQL
  say "✓ Secreto de push listo."
}

apply_migrations() {
  ensure_history

  local file version user applied
  for file in "$MIGRATIONS_DIR"/*.sql; do
    version="$(basename "$file")"
    applied="$(psql_as postgres -tAc "select 1 from public.schema_migrations where version = '$version'")"

    if [ "$applied" = "1" ]; then
      say "↷ ${version} ya estaba aplicada."
      continue
    fi

    user="postgres"
    if [[ "$version" == 0001_* || "$version" == *_storage.sql ]]; then
      user="supabase_admin"
    fi

    say "▶ Aplicando ${version} (${user})…"
    psql_as "$user" -1 -f - < "$file"
    psql_as postgres -c "insert into public.schema_migrations (version) values ('$version') on conflict do nothing;" >/dev/null
    say "✓ ${version}"
  done

  say "▶ Rellenando perfiles y preferencias de cuentas existentes…"
  psql_as postgres -1 -f - < "$ROOT_DIR/infra/supabase/backfill.sql"
  setup_push_secret
  psql_as postgres -c "notify pgrst, 'reload schema';" >/dev/null

  say ""
  say "✅ Migraciones aplicadas."
  say "   Siguiente: pnpm db:check"
}

reset_database() {
  local assume_yes=false
  local arg
  for arg in "$@"; do
    if [ "$arg" = "--yes" ]; then
      assume_yes=true
    fi
  done

  require_container

  if [ "$assume_yes" != "true" ]; then
    say "⚠️  Esto borrará las tablas y datos de Nortia."
    say "   Las cuentas de Auth se conservan; sus perfiles se vuelven a crear."
    read -r -p "¿Continuar? (s/N) " answer
    case "$answer" in
      s|S|si|sí|Sí) ;;
      *) say "Cancelado."; return 0 ;;
    esac
  fi

  say "▶ Preparando un esquema limpio…"
  psql_as postgres <<'SQL'
drop trigger if exists on_auth_user_created on auth.users;
drop trigger if exists on_auth_user_created_preferences on auth.users;

drop schema if exists public cascade;
create schema public;

grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
SQL

  say "▶ Aplicando todas las migraciones…"
  apply_migrations

  say ""
  say "✅ Base reconstruida."
  say "   Comprueba con: pnpm db:check"
}

check_database() {
  require_container
  say "▶ Revisando tablas, RLS, funciones y semillas…"
  psql_as postgres -f - < "$ROOT_DIR/infra/supabase/check.sql"
  say ""
  say "✅ Revisión completada."
}

make_admin() {
  local email="${1:-}"
  if [ -z "$email" ]; then
    fail "Uso: pnpm db:admin correo@ejemplo.com"
  fi

  require_container

  local count
  count="$(psql_as postgres -v email="$email" -tA <<'SQL'
select count(*) from auth.users where lower(email) = lower(:'email');
SQL
)"
  if [ "$count" = "0" ]; then
    fail "No encontré una cuenta con ese correo. Regístrate primero."
  fi

  local role
  role="$(psql_as postgres -v email="$email" -tA <<'SQL'
update public.profiles p
set role = case
  when p.role = 'super_admin'::public.user_role then 'super_admin'::public.user_role
  when exists (
    select 1 from public.profiles
    where role = 'super_admin'::public.user_role
  ) then 'admin'::public.user_role
  else 'super_admin'::public.user_role
end
from auth.users u
where u.id = p.id
  and lower(u.email) = lower(:'email')
returning p.role;
SQL
)"

  if [ "$role" = "super_admin" ]; then
    say "✅ Listo. La cuenta ${email} ahora es super-administradora."
  else
    say "✅ Listo. La cuenta ${email} ahora es administradora."
  fi
  say "   Vuelve a entrar o recarga la sesión para que la app lo note."
}

usage() {
  cat <<'TXT'
Uso: bash infra/scripts/db.sh <comando>

Comandos:
  migrate        Aplica las migraciones pendientes y rellena perfiles.
  reset          Borra y reconstruye solo las tablas de Nortia.
                 Añade --yes para no pedir confirmación.
  check          Revisa tablas, RLS, funciones y semillas.
  admin <email>  Marca una cuenta como administradora.

Ejemplos:
  pnpm db:migrate
  pnpm db:reset
  pnpm db:check
  pnpm db:admin tu@correo.com
TXT
}

command="${1:-help}"
shift || true

case "$command" in
  migrate) apply_migrations ;;
  reset) reset_database "$@" ;;
  check) check_database ;;
  admin) make_admin "$@" ;;
  help|-h|--help) usage ;;
  *) usage; exit 1 ;;
esac
