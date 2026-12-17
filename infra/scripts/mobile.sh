#!/usr/bin/env bash
# Prepara y sirve la PWA por HTTPS en la red local para instalarla en el celular.
# Uso:
#   pnpm mobile:setup   # certificados, .env.mobile y CA descargable
#   pnpm mobile:serve   # compila en modo mobile y sirve en https://<IP>:5443
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CERTS_DIR="$ROOT/infra/certs"
ENV_FILE="$ROOT/.env"
MOBILE_ENV="$ROOT/.env.mobile"
CA_CERT="$CERTS_DIR/ca.crt"
CA_KEY="$CERTS_DIR/ca.key"
SERVER_CERT="$CERTS_DIR/mobile.crt"
SERVER_KEY="$CERTS_DIR/mobile.key"
HTTPS_PORT=5443
CA_HTTP_PORT=5080

detect_lan_ip() {
  if [[ -n "${LAN_IP:-}" ]]; then
    echo "$LAN_IP"
    return
  fi
  local ip
  ip="$(ip route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i <= NF; i++) if ($i == "src") { print $(i + 1); exit }}')"
  if [[ -z "$ip" ]]; then
    ip="$(hostname -I | awk '{print $1}')"
  fi
  if [[ -z "$ip" ]]; then
    echo "No se pudo detectar la IP local. Define LAN_IP=192.168.x.x" >&2
    exit 1
  fi
  echo "$ip"
}

generate_certs() {
  local ip="$1"
  mkdir -p "$CERTS_DIR"
  chmod 700 "$CERTS_DIR"

  if [[ ! -f "$CA_CERT" || ! -f "$CA_KEY" ]]; then
    echo "Generando autoridad local de Nortia..."
    openssl req -x509 -newkey rsa:2048 -sha256 -days 3650 -nodes \
      -keyout "$CA_KEY" -out "$CA_CERT" \
      -subj "/CN=Nortia Dev CA" \
      -addext "basicConstraints=critical,CA:TRUE" \
      -addext "keyUsage=critical,keyCertSign,cRLSign" >/dev/null 2>&1
  fi

  local needs_server_cert=1
  if [[ -f "$SERVER_CERT" && -f "$SERVER_KEY" ]]; then
    if openssl x509 -in "$SERVER_CERT" -noout -ext subjectAltName 2>/dev/null \
      | grep -q "IP Address:$ip"; then
      needs_server_cert=0
    fi
  fi

  if [[ "$needs_server_cert" == "1" ]]; then
    echo "Generando certificado HTTPS para $ip..."
    local ext
    ext="$(mktemp)"
    cat >"$ext" <<EOF
basicConstraints=CA:FALSE
keyUsage=digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=IP:${ip},IP:127.0.0.1,DNS:localhost
EOF
    openssl req -newkey rsa:2048 -sha256 -nodes \
      -keyout "$SERVER_KEY" -out "$CERTS_DIR/mobile.csr" \
      -subj "/CN=Nortia Mobile (${ip})" >/dev/null 2>&1
    openssl x509 -req -in "$CERTS_DIR/mobile.csr" \
      -CA "$CA_CERT" -CAkey "$CA_KEY" -CAcreateserial \
      -out "$SERVER_CERT" -days 825 -sha256 -extfile "$ext" >/dev/null 2>&1
    rm -f "$ext" "$CERTS_DIR/mobile.csr" "$CERTS_DIR/ca.srl"
  fi

  chmod 600 "$CA_KEY" "$SERVER_KEY"
  mkdir -p "$ROOT/apps/web/public"
  cp "$CA_CERT" "$ROOT/apps/web/public/nortia-mobile-ca.crt"
}

write_mobile_env() {
  local ip="$1"
  if [[ ! -f "$ENV_FILE" ]]; then
    echo "Falta .env. Ejecuta primero: pnpm run setup" >&2
    exit 1
  fi
  local anon_key
  anon_key="$(grep -E '^VITE_SUPABASE_ANON_KEY=' "$ENV_FILE" | head -1 | cut -d= -f2- || true)"
  if [[ -z "$anon_key" ]]; then
    anon_key="$(grep -E '^SUPABASE_ANON_KEY=' "$ENV_FILE" | head -1 | cut -d= -f2- || true)"
  fi
  if [[ -z "$anon_key" ]]; then
    echo "No se encontró VITE_SUPABASE_ANON_KEY en .env" >&2
    exit 1
  fi

  cat >"$MOBILE_ENV" <<EOF
# Generado por pnpm mobile:setup (IP local: $ip). No editar a mano.
VITE_SUPABASE_URL=https://${ip}:${HTTPS_PORT}/sb
VITE_API_URL=https://${ip}:${HTTPS_PORT}/sb
VITE_SUPABASE_ANON_KEY=${anon_key}
VITE_WEB_URL=https://${ip}:${HTTPS_PORT}
EOF
  echo "Escrito .env.mobile con Supabase por https://${ip}:${HTTPS_PORT}/sb"
}

allow_auth_redirects() {
  local ip="$1"
  python3 - "$ENV_FILE" "$ip" "$HTTPS_PORT" <<'PY'
import pathlib, sys
env_path, ip, port = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
origin = f"https://{ip}:{port}"
host = f"{ip}:{port}"
lines = env_path.read_text().splitlines()
out = []
changed = False
seen = set()
for line in lines:
    if line.startswith("ADDITIONAL_REDIRECT_URLS="):
        seen.add("ADDITIONAL_REDIRECT_URLS")
        values = [v for v in line.split("=", 1)[1].split(",") if v]
        for extra in (origin, f"{origin}/**"):
            if extra not in values:
                values.append(extra)
                changed = True
        line = "ADDITIONAL_REDIRECT_URLS=" + ",".join(values)
    elif line.startswith("MAILER_EXTERNAL_HOSTS="):
        seen.add("MAILER_EXTERNAL_HOSTS")
        values = [v for v in line.split("=", 1)[1].split(",") if v]
        if host not in values:
            values.append(host)
            changed = True
        line = "MAILER_EXTERNAL_HOSTS=" + ",".join(values)
    out.append(line)
if "ADDITIONAL_REDIRECT_URLS" not in seen:
    out.append(f"ADDITIONAL_REDIRECT_URLS={origin},{origin}/**")
    changed = True
if "MAILER_EXTERNAL_HOSTS" not in seen:
    out.append(f"MAILER_EXTERNAL_HOSTS={host}")
    changed = True
if changed:
    env_path.write_text("\n".join(out) + "\n")
    print(f"Añadido {origin} a los redirects de Supabase en .env")
PY
}

print_instructions() {
  local ip="$1"
  cat <<EOF

────────────────────────────────────────────────────────────
PWA lista para el celular (misma red Wi-Fi que este equipo)

1. Instala la CA local en el celular (solo la primera vez):
   Android: abre http://${ip}:${CA_HTTP_PORT}/nortia-mobile-ca.crt
            Ajustes → Seguridad → Cifrado y credenciales →
            Instalar un certificado → Certificado de CA.
   iPhone:  abre http://${ip}:${CA_HTTP_PORT}/nortia-mobile-ca.crt,
            permite el perfil y luego en Ajustes → General →
            Información → Ajustes de confianza de certificados,
            activa "Nortia Dev CA".

2. Abre la app: https://${ip}:${HTTPS_PORT}/map
   Chrome (Android): menú ⋮ → "Instalar aplicación".
   Safari (iPhone): Compartir → "Añadir a pantalla de inicio".

Si cambias de red o IP: vuelve a ejecutar pnpm mobile:setup.
Si Supabase no tomó los nuevos redirects: pnpm supabase:up.
────────────────────────────────────────────────────────────
EOF
}

run_setup() {
  local ip
  ip="$(detect_lan_ip)"
  generate_certs "$ip"
  write_mobile_env "$ip"
  allow_auth_redirects "$ip"
  echo "IP local: $ip"
  print_instructions "$ip"
}

run_serve() {
  local ip
  ip="$(detect_lan_ip)"
  if [[ ! -f "$SERVER_CERT" || ! -f "$SERVER_KEY" || ! -f "$MOBILE_ENV" ]]; then
    run_setup
  fi

  echo "Compilando PWA en modo mobile..."
  node "$ROOT/apps/web/scripts/copy-piper-assets.mjs"
  (cd "$ROOT" && pnpm --filter @nortia/web exec vite build --mode mobile)

  echo "Sirviendo certificado CA por HTTP en el puerto ${CA_HTTP_PORT}..."
  node - "$CA_CERT" "$ip" "$HTTPS_PORT" "$CA_HTTP_PORT" <<'NODE' &
const http = require('node:http')
const fs = require('node:fs')
const [caPath, ip, httpsPort, caPort] = process.argv.slice(2)
http
  .createServer((req, res) => {
    if (req.url && req.url.startsWith('/nortia-mobile-ca.crt')) {
      res.writeHead(200, {
        'Content-Type': 'application/x-x509-ca-cert',
        'Content-Disposition': 'attachment; filename="nortia-mobile-ca.crt"',
      })
      fs.createReadStream(caPath).pipe(res)
      return
    }
    res.writeHead(302, { Location: `https://${ip}:${httpsPort}/map` })
    res.end()
  })
  .listen(Number(caPort), '0.0.0.0')
NODE
  CA_SERVER_PID=$!
  trap 'kill "${CA_SERVER_PID:-0}" 2>/dev/null || true' EXIT

  print_instructions "$ip"
  echo "Servidor HTTPS: https://${ip}:${HTTPS_PORT}"
  cd "$ROOT"
  NORTIA_HTTPS=1 NORTIA_PORT="$HTTPS_PORT" \
    pnpm --filter @nortia/web exec vite preview --mode mobile \
      --host 0.0.0.0 --port "$HTTPS_PORT"
}

case "${1:-}" in
  setup) run_setup ;;
  serve) run_serve ;;
  *)
    echo "Uso: $0 {setup|serve}" >&2
    exit 1
    ;;
esac
