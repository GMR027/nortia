#!/usr/bin/env bash
# ===========================================================================
# deploy.sh — construye, publica y despliega Nortia en el clúster.
#
# Uso:
#   ./deploy.sh                    # tag auto-incremental + build + deploy
#   ./deploy.sh 7                  # usar un tag concreto
#   ./deploy.sh --skip-build       # solo helm upgrade con el último tag
#   ./deploy.sh --seed-valhalla    # además siembra el PVC de Valhalla con
#                                  # los datos locales de infra/valhalla/custom_files
#   ./deploy.sh --admin correo@x   # promueve una cuenta a admin/super_admin
# ===========================================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

REPO_WEB="gmr27/nortia"
REPO_FUNCTIONS="gmr27/nortia-functions"
NAMESPACE="nortia"
RELEASE="nortia"
CHART_DIR="$ROOT_DIR/helm/nortia"
VALUES_FILE="$CHART_DIR/values.local.yaml"
TAG_FILE="$ROOT_DIR/.deploy-tag"

verde()    { printf '\033[32m%s\033[0m\n' "$*"; }
amarillo() { printf '\033[33m%s\033[0m\n' "$*"; }
rojo()     { printf '\033[31m%s\033[0m\n' "$*" >&2; }

usage() {
  cat <<'TXT'
Uso: ./deploy.sh [opciones] [tag]

  tag                      tag concreto de imagen (por defecto: último + 1)
  --skip-build             no reconstruye; usa el último tag guardado
  --seed-valhalla          copia infra/valhalla/custom_files al PVC de Valhalla
  --admin <correo>         promueve la cuenta en el clúster y termina
  --prepare                solo genera values.local, sincroniza y valida el chart
  -h, --help               muestra esta ayuda
TXT
}

ensure_tools() {
  for cmd in docker helm kubectl python3; do
    command -v "$cmd" >/dev/null 2>&1 || {
      rojo "Falta '$cmd' en el PATH."
      exit 1
    }
  done
  if ! grep -q '"auths"' ~/.docker/config.json 2>/dev/null \
     || grep -q '"auths"[[:space:]]*:[[:space:]]*{}' ~/.docker/config.json 2>/dev/null; then
    rojo "No hay credencial de Docker Hub. Ejecuta primero: docker login"
    exit 1
  fi
}

# Devuelve un valor del chart (values.yaml, con prioridad de values.local.yaml).
chart_value() {
  python3 - "$CHART_DIR/values.yaml" "$VALUES_FILE" "$1" <<'PY'
import sys, yaml
base = yaml.safe_load(open(sys.argv[1])) or {}
local_path = sys.argv[2]
try:
    local = yaml.safe_load(open(local_path)) or {}
except FileNotFoundError:
    local = {}

def lookup(d, path):
    cur = d
    for key in path.split('.'):
        if not isinstance(cur, dict) or key not in cur:
            return None
        cur = cur[key]
    return cur

value = lookup(local, sys.argv[3])
if value is None:
    value = lookup(base, sys.argv[3])
if value is None:
    sys.exit(f'No encontré {sys.argv[3]} en values.yaml / values.local.yaml')
print(value)
PY
}

ensure_values_local() {
  if [[ -f "$VALUES_FILE" ]]; then
    return
  fi
  if [[ ! -f "$ROOT_DIR/.env" ]]; then
    rojo "Falta $VALUES_FILE y no existe .env para tomar el SMTP de IONOS."
    exit 1
  fi
  verde "==> Generando $VALUES_FILE con secretos nuevos de producción..."
  python3 - "$ROOT_DIR" "$VALUES_FILE" <<'PY'
import base64, hashlib, hmac, json, re, secrets, subprocess, sys, time
from pathlib import Path

root = Path(sys.argv[1])
out = Path(sys.argv[2])
env_path = root / '.env'

def env_get(key: str) -> str:
    if not env_path.exists():
        return ''
    for raw in env_path.read_text().splitlines():
        s = raw.strip()
        if not s or s.startswith('#'):
            continue
        m = re.match(r'^' + re.escape(key) + r'\s*(?:=\s*|\s+)(.*)$', s)
        if m:
            return m.group(1).strip()
    return ''

smtp_user = env_get('EMAIL_HOST_USER') or env_get('SMTP_USER') or 'donotreply@iguzman.com.mx'
smtp_pass = env_get('EMAIL_HOST_PASSWORD') or env_get('SMTP_PASS')
if not smtp_pass:
    raise SystemExit('No encontré EMAIL_HOST_PASSWORD/SMTP_PASS en .env para configurar SMTP de IONOS.')

vapid_out = subprocess.check_output(
    ['node', str(root / 'infra/scripts/vapid-keys.mjs')],
    text=True,
)
vapid = {}
for line in vapid_out.splitlines():
    if '=' in line:
        k, v = line.split('=', 1)
        vapid[k.strip()] = v.strip()
if not vapid.get('VAPID_PUBLIC_KEY') or not vapid.get('VAPID_PRIVATE_KEY'):
    raise SystemExit('No pude generar las claves VAPID.')

def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b'=').decode()

def make_jwt(role: str, secret: str) -> str:
    now = int(time.time())
    header = b64url(json.dumps({'alg': 'HS256', 'typ': 'JWT'}, separators=(',', ':')).encode())
    payload = b64url(json.dumps({
        'role': role,
        'iss': 'supabase',
        'iat': now,
        'exp': now + 315360000,
    }, separators=(',', ':')).encode())
    sig = b64url(hmac.new(secret.encode(), f'{header}.{payload}'.encode(), hashlib.sha256).digest())
    return f'{header}.{payload}.{sig}'

postgres_password = secrets.token_hex(24)
jwt_secret = secrets.token_hex(32)
vals = {
    'postgresPassword': postgres_password,
    'jwtSecret': jwt_secret,
    'anonKey': make_jwt('anon', jwt_secret),
    'serviceRoleKey': make_jwt('service_role', jwt_secret),
    'pgMetaCryptoKey': secrets.token_hex(32),
    'secretKeyBase': secrets.token_hex(64),
    'realtimeReleaseCookie': secrets.token_hex(32),
    'realtimeDbEncKey': 'supabaserealtime',
    's3ProtocolAccessKeySecret': secrets.token_hex(32),
    'deletionHashSecret': secrets.token_hex(32),
    'legalIpSalt': secrets.token_hex(32),
    'vapidPublicKey': vapid['VAPID_PUBLIC_KEY'],
    'vapidPrivateKey': vapid['VAPID_PRIVATE_KEY'],
    'dashboardPassword': secrets.token_hex(16),
    'smtpUser': smtp_user,
    'smtpPass': smtp_pass,
}

lines = ['secrets:']
for key, value in vals.items():
    lines.append(f'  {key}: {json.dumps(value)}')
out.write_text('\n'.join(lines) + '\n')
out.chmod(0o600)
PY
  verde "✅ $VALUES_FILE creado (permisos 0600)."
}

sync_chart_files() {
  local files_dir="$CHART_DIR/files"
  rm -rf "$files_dir"
  mkdir -p "$files_dir/migrations" "$files_dir/db" "$files_dir/api" "$files_dir/templates" "$files_dir/valhalla"

  cp "$ROOT_DIR"/infra/supabase/migrations/*.sql "$files_dir/migrations/"
  cp "$ROOT_DIR/infra/supabase/backfill.sql" "$files_dir/backfill.sql"

  cp "$ROOT_DIR/infra/volumes/db/_supabase.sql" "$files_dir/db/_supabase.sql"
  cp "$ROOT_DIR/infra/volumes/db/realtime.sql" "$files_dir/db/realtime.sql"
  cp "$ROOT_DIR/infra/volumes/db/roles.sql" "$files_dir/db/roles.sql"
  cp "$ROOT_DIR/infra/volumes/db/jwt.sql" "$files_dir/db/jwt.sql"

  cp "$ROOT_DIR/infra/volumes/templates/magic-link.html" "$files_dir/templates/magic-link.html"
  cp "$ROOT_DIR/infra/valhalla/valhalla.json" "$files_dir/valhalla/valhalla.json"

  # Kong: quitar la ruta pública de Studio y apuntar Realtime a su Service de K8s.
  python3 - "$ROOT_DIR/infra/volumes/api/kong.template.yml" "$files_dir/api/kong.template.yml" <<'PY'
import sys
from pathlib import Path
src = Path(sys.argv[1]).read_text()
marker = '  # Supabase Studio'
idx = src.find(marker)
if idx != -1:
    src = src[:idx].rstrip() + '\n'
src = src.replace('http://realtime-dev.supabase-realtime:4000', 'http://realtime-dev:4000')
Path(sys.argv[2]).write_text(src)
PY
}

promote_admin() {
  local email="$1"
  kubectl get ns "$NAMESPACE" >/dev/null 2>&1 || {
    rojo "No existe el namespace $NAMESPACE. Despliega primero."
    exit 1
  }
  kubectl -n "$NAMESPACE" rollout status deployment/db --timeout=120s >/dev/null
  local role
  role="$(kubectl -n "$NAMESPACE" exec -i -c db deployment/db -- \
    psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q -tA -v email="$email" <<'SQL'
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
  role="$(printf '%s' "$role" | tr -d '[:space:]')"
  if [[ -z "$role" ]]; then
    rojo "No encontré una cuenta con el correo $email. Regístrate primero."
    exit 1
  fi
  if [[ "$role" == "super_admin" ]]; then
    verde "✅ $email ahora es super-administradora."
  else
    verde "✅ $email ahora es administradora."
  fi
}

seed_valhalla() {
  local src="$ROOT_DIR/infra/valhalla/custom_files"
  if [[ ! -f "$src/valhalla_tiles.tar" ]]; then
    amarillo "No hay datos locales de Valhalla en $src; se deja que el contenedor los construya."
    return 0
  fi
  verde "==> Sembrando el PVC de Valhalla con los datos locales (~817 MB)..."
  kubectl -n "$NAMESPACE" scale deployment/valhalla --replicas=0 >/dev/null

  local i
  for ((i = 0; i < 90; i++)); do
    if [[ -z "$(kubectl -n "$NAMESPACE" get pods -l app=valhalla --no-headers 2>/dev/null || true)" ]]; then
      break
    fi
    sleep 2
  done

  kubectl -n "$NAMESPACE" delete pod valhalla-seed --ignore-not-found=true --wait=true >/dev/null 2>&1 || true

  cat <<EOF | kubectl apply -f - >/dev/null
apiVersion: v1
kind: Pod
metadata:
  name: valhalla-seed
  namespace: ${NAMESPACE}
spec:
  restartPolicy: Never
  nodeSelector:
    kubernetes.io/hostname: master
  containers:
    - name: seed
      image: busybox:1.36
      command: ["sh", "-c", "sleep 3600"]
      volumeMounts:
        - name: data
          mountPath: /custom_files
  volumes:
    - name: data
      persistentVolumeClaim:
        claimName: nortia-valhalla-data
EOF

  kubectl -n "$NAMESPACE" wait --for=condition=Ready pod/valhalla-seed --timeout=120s >/dev/null
  tar -C "$src" -cf - . | kubectl -n "$NAMESPACE" exec -i valhalla-seed -- sh -c 'tar -xf - -C /custom_files'
  kubectl -n "$NAMESPACE" exec valhalla-seed -- sh -c 'chown -R 1000:1000 /custom_files'
  kubectl -n "$NAMESPACE" delete pod valhalla-seed --wait=true --timeout=60s >/dev/null

  kubectl -n "$NAMESPACE" scale deployment/valhalla --replicas=1 >/dev/null
  kubectl -n "$NAMESPACE" rollout status deployment/valhalla --timeout=600s
}

# --- Argumentos ------------------------------------------------------------
TAG_ARG=""
DO_BUILD=1
SEED_VALHALLA=0
ADMIN_EMAIL=""
PREPARE_ONLY=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --admin)
      [[ $# -ge 2 ]] || { rojo "Falta el correo para --admin"; exit 1; }
      ADMIN_EMAIL="$2"
      shift 2
      ;;
    --seed-valhalla)
      SEED_VALHALLA=1
      shift
      ;;
    --skip-build)
      DO_BUILD=0
      shift
      ;;
    --prepare)
      PREPARE_ONLY=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    [0-9]*)
      TAG_ARG="$1"
      shift
      ;;
    *)
      rojo "Opción desconocida: $1"
      usage
      exit 1
      ;;
  esac
done

if [[ -n "$ADMIN_EMAIL" ]]; then
  ensure_tools
  promote_admin "$ADMIN_EMAIL"
  exit 0
fi

ensure_tools
ensure_values_local
sync_chart_files

# --- Tag -------------------------------------------------------------------
if [[ -n "$TAG_ARG" ]]; then
  TAG="$TAG_ARG"
elif [[ $DO_BUILD -eq 0 && -f "$TAG_FILE" ]]; then
  TAG="$(cat "$TAG_FILE")"
else
  ULTIMO=0
  [[ -f "$TAG_FILE" ]] && ULTIMO="$(cat "$TAG_FILE")"
  [[ "$ULTIMO" =~ ^[0-9]+$ ]] || ULTIMO=0
  TAG=$((ULTIMO + 1))
fi
verde "==> Tag de esta versión: $TAG"

WEB_HOST="$(chart_value hosts.web)"
ADMIN_HOST="$(chart_value hosts.admin)"
WEB_URL="$(chart_value urls.site)"
SUPABASE_URL="$(chart_value urls.supabasePublic)"
ANON_KEY="$(chart_value secrets.anonKey)"
VAPID_PUBLIC_KEY="$(chart_value secrets.vapidPublicKey)"

# Validar el chart antes de construir imágenes
helm template "$RELEASE" "$CHART_DIR" \
  --namespace "$NAMESPACE" \
  -f "$CHART_DIR/values.yaml" \
  -f "$VALUES_FILE" \
  --set web.tag="$TAG" --set functions.tag="$TAG" >/dev/null
verde "==> Chart validado con helm template."

if [[ $PREPARE_ONLY -eq 1 ]]; then
  verde "==> Preparación completada (sin construir ni desplegar)."
  exit 0
fi

# --- Build -----------------------------------------------------------------
if [[ $DO_BUILD -eq 1 ]]; then
  verde "==> Construyendo imagen web/admin $REPO_WEB:$TAG..."
  docker build -f Dockerfile.web \
    --build-arg VITE_SUPABASE_URL="$SUPABASE_URL" \
    --build-arg VITE_SUPABASE_ANON_KEY="$ANON_KEY" \
    --build-arg VITE_WEB_URL="$WEB_URL" \
    --build-arg VITE_VAPID_PUBLIC_KEY="$VAPID_PUBLIC_KEY" \
    --build-arg VITE_NOMINATIM_URL="${NOMINATIM_URL:-}" \
    --build-arg NORTIA_BUILD="$TAG" \
    -t "$REPO_WEB:$TAG" -t "$REPO_WEB:latest" .

  # Mismos argumentos que arriba: reutiliza la caché y solo extrae los mapas.
  verde "==> Guardando mapas de código en infra/sourcemaps/$TAG..."
  docker build -f Dockerfile.web --target sourcemaps \
    --build-arg VITE_SUPABASE_URL="$SUPABASE_URL" \
    --build-arg VITE_SUPABASE_ANON_KEY="$ANON_KEY" \
    --build-arg VITE_WEB_URL="$WEB_URL" \
    --build-arg VITE_VAPID_PUBLIC_KEY="$VAPID_PUBLIC_KEY" \
    --build-arg VITE_NOMINATIM_URL="${NOMINATIM_URL:-}" \
    --build-arg NORTIA_BUILD="$TAG" \
    --output "type=local,dest=infra/sourcemaps/$TAG" .

  verde "==> Construyendo imagen de funciones $REPO_FUNCTIONS:$TAG..."
  docker build -f Dockerfile.functions \
    -t "$REPO_FUNCTIONS:$TAG" -t "$REPO_FUNCTIONS:latest" .

  verde "==> Subiendo imágenes a Docker Hub..."
  docker push "$REPO_WEB:$TAG"
  docker push "$REPO_WEB:latest"
  docker push "$REPO_FUNCTIONS:$TAG"
  docker push "$REPO_FUNCTIONS:latest"
fi

# --- Deploy ----------------------------------------------------------------
verde "==> Desplegando con Helm en el namespace '$NAMESPACE'..."
helm upgrade --install "$RELEASE" "$CHART_DIR" \
  --namespace "$NAMESPACE" \
  --create-namespace \
  -f "$CHART_DIR/values.yaml" \
  -f "$VALUES_FILE" \
  --set web.tag="$TAG" --set functions.tag="$TAG" \
  --timeout 10m

verde "==> Esperando rollouts..."
for dep in db auth rest realtime storage meta studio functions mail-templates kong web; do
  kubectl -n "$NAMESPACE" rollout status "deployment/$dep" --timeout=240s
done

if [[ $SEED_VALHALLA -eq 1 ]]; then
  seed_valhalla
else
  kubectl -n "$NAMESPACE" rollout status deployment/valhalla --timeout=900s
fi

echo "$TAG" > "$TAG_FILE"

echo
verde "==> Despliegue completado. Estado actual:"
kubectl -n "$NAMESPACE" get pods,svc,ingress,pvc
echo
verde "Web:   https://$WEB_HOST"
verde "Admin: https://$ADMIN_HOST"
verde "API:   $SUPABASE_URL"
verde "Rutas: https://$WEB_HOST/valhalla/status"
echo
amarillo "Primer registro: cuando crees tu cuenta, promuévela con:"
amarillo "  ./deploy.sh --admin tu-correo@ejemplo.com"
