#!/usr/bin/env bash
# Compila e instala la app Android de Nortia (WebView sobre la PWA HTTPS local).
# Uso:
#   bash infra/scripts/android.sh build
#   bash infra/scripts/android.sh install [serial-de-adb]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ANDROID_DIR="$ROOT/infra/android"
CERTS_DIR="$ROOT/infra/certs"
HTTPS_PORT=5443
APK="$ANDROID_DIR/app/build/outputs/apk/debug/app-debug.apk"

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

prepare_assets() {
  local ip="$1"
  if [[ ! -f "$CERTS_DIR/ca.crt" ]]; then
    bash "$ROOT/infra/scripts/mobile.sh" setup >/dev/null
  fi
  mkdir -p "$ANDROID_DIR/app/src/main/res/raw"
  cp "$CERTS_DIR/ca.crt" "$ANDROID_DIR/app/src/main/res/raw/nortia_ca.pem"

  python3 - "$ROOT/apps/web/public/icons/icon-512.png" "$ANDROID_DIR/app/src/main/res" <<'PY'
import pathlib, sys
from PIL import Image
source = Image.open(sys.argv[1]).convert("RGBA")
res = pathlib.Path(sys.argv[2])
sizes = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
for density, size in sizes.items():
    folder = res / f"mipmap-{density}"
    folder.mkdir(parents=True, exist_ok=True)
    icon = source.resize((size, size), Image.LANCZOS)
    icon.save(folder / "ic_launcher.png")
    mask = Image.new("L", (size, size), 0)
    from PIL import ImageDraw
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    round_icon = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    round_icon.paste(icon, (0, 0), mask)
    round_icon.save(folder / "ic_launcher_round.png")
PY
  echo "URL de inicio: https://${ip}:${HTTPS_PORT}/map"
}

build_apk() {
  local ip="$1"
  prepare_assets "$ip"
  export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
  export ANDROID_SDK_ROOT="$ANDROID_HOME"
  cd "$ANDROID_DIR"
  ./gradlew --no-daemon assembleDebug -PstartUrl="https://${ip}:${HTTPS_PORT}/map"
  echo "APK: $APK"
}

install_apk() {
  local serial="${1:-}"
  local adb_args=()
  if [[ -n "$serial" ]]; then
    adb_args=(-s "$serial")
  else
    mapfile -t devices < <(adb devices | awk 'NR > 1 && $2 == "device" { print $1 }')
    if [[ ${#devices[@]} -eq 0 ]]; then
      echo "No hay dispositivos adb conectados. Conecta por Wi-Fi o USB primero." >&2
      exit 1
    fi
    serial="${devices[0]}"
    adb_args=(-s "$serial")
  fi
  echo "Instalando en $serial..."
  adb "${adb_args[@]}" install -r "$APK"
  adb "${adb_args[@]}" shell am start -n com.nortia.app/.MainActivity >/dev/null
  echo "Nortia instalada y abierta en $serial"
}

command="${1:-install}"
serial="${2:-}"
ip="$(detect_lan_ip)"

case "$command" in
  build)
    build_apk "$ip"
    ;;
  install)
    build_apk "$ip"
    install_apk "$serial"
    ;;
  *)
    echo "Uso: $0 {build|install} [serial-de-adb]" >&2
    exit 1
    ;;
esac
