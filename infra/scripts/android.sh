#!/usr/bin/env bash
# Compila e instala la app Android nativa de Nortia (Kotlin + Compose + Material 3).
# Usa el backend público de producción y firma el APK release con la llave local.
#
# Uso:
#   bash infra/scripts/android.sh build
#   bash infra/scripts/android.sh install [serial-de-adb]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ANDROID_DIR="$ROOT/infra/android"
ANDROID_ENV="$ROOT/.env.android"
VERSION="$(sed -n "s/.*versionName '\([^']*\)'.*/\1/p" "$ANDROID_DIR/app/build.gradle" | head -1)"
APK="$ANDROID_DIR/app/build/outputs/apk/release/app-release.apk"
DIST_APK="$ANDROID_DIR/dist/nortia-android-${VERSION}.apk"
PUBLIC_URL="${NORTIA_PUBLIC_URL:-https://nortia.iguzman.com.mx}"
WEB_DIR="$ROOT/apps/web"

write_android_env() {
  python3 - "$ROOT" "$PUBLIC_URL" <<'PY'
import os
import pathlib
import re
import sys

root = pathlib.Path(sys.argv[1])
public = sys.argv[2].rstrip("/")
anon = os.environ.get("NORTIA_SUPABASE_ANON_KEY", "").strip()

values_file = root / "helm/nortia/values.local.yaml"
if values_file.exists() and not anon:
    text = values_file.read_text()
    match = re.search(r"^\s*anonKey:\s*['\"]?([^'\"\n]+?)['\"]?\s*$", text, re.M)
    if match:
        anon = match.group(1).strip()

if not anon:
    raise SystemExit(
        "Falta la clave publica de Supabase de produccion. "
        "Crea helm/nortia/values.local.yaml o exporta NORTIA_SUPABASE_ANON_KEY."
    )

env_path = root / ".env.android"
env_path.write_text(
    "\n".join(
        [
            "# Generado por infra/scripts/android.sh. No editar a mano.",
            f"VITE_SUPABASE_URL={public}/sb",
            f"VITE_API_URL={public}/sb",
            f"VITE_SUPABASE_ANON_KEY={anon}",
            f"VITE_WEB_URL={public}",
            f"VITE_VALHALLA_URL={public}/valhalla",
            "",
        ]
    )
)
env_path.chmod(0o600)
print(f"Backend Android: {public}")
PY
}

prepare_icons() {
  mkdir -p "$ANDROID_DIR/app/src/main/res"
  python3 - "$WEB_DIR/public/icons/icon-512.png" "$ANDROID_DIR/app/src/main/res" <<'PY'
import pathlib
import sys
from PIL import Image, ImageDraw

source_path = pathlib.Path(sys.argv[1])
if not source_path.exists():
    raise SystemExit(1)
source = Image.open(source_path).convert("RGBA")
res = pathlib.Path(sys.argv[2])
sizes = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
for density, size in sizes.items():
    folder = res / f"mipmap-{density}"
    folder.mkdir(parents=True, exist_ok=True)
    icon = source.resize((size, size), Image.LANCZOS)
    icon.save(folder / "ic_launcher.png")
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    round_icon = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    round_icon.paste(icon, (0, 0), mask)
    round_icon.save(folder / "ic_launcher_round.png")
PY
}

build_apk() {
  export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
  export ANDROID_SDK_ROOT="$ANDROID_HOME"

  write_android_env
  prepare_icons || true
  bash "$ROOT/infra/scripts/android-release-key.sh" >/dev/null

  echo "Compilando app Android nativa (release)..."
  (cd "$ANDROID_DIR" && ./gradlew --no-daemon --console=plain :app:testDebugUnitTest :app:assembleRelease -PpublicUrl="$PUBLIC_URL")

  if [[ ! -f "$APK" ]]; then
    echo "No se encontró el APK release en $APK." >&2
    exit 1
  fi

  local build_tools
  build_tools="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
  "$build_tools/apksigner" verify "$APK"

  mkdir -p "$(dirname "$DIST_APK")"
  cp -f "$APK" "$DIST_APK"
  # Sin este archivo no se pueden leer las trazas de error de esta versión.
  local mapping="$ANDROID_DIR/app/build/outputs/mapping/release/mapping.txt"
  [[ -f "$mapping" ]] && cp -f "$mapping" "${DIST_APK%.apk}.mapping.txt"
  echo "APK firmado: $DIST_APK"
  ls -lh "$DIST_APK"
}

install_apk() {
  local serial="${1:-}"
  local adb_args=()
  if [[ -n "$serial" ]]; then
    adb_args=(-s "$serial")
  else
    mapfile -t devices < <(adb devices | awk 'NR > 1 && $2 == "device" { print $1 }')
    if [[ ${#devices[@]} -eq 0 ]]; then
      echo "No hay dispositivos adb conectados. Conecta por USB o Wi-Fi primero." >&2
      exit 1
    fi
    serial="${devices[0]}"
    adb_args=(-s "$serial")
  fi
  echo "Instalando en $serial..."
  local out
  if ! out="$(adb "${adb_args[@]}" install -r "$APK" 2>&1)"; then
    if echo "$out" | grep -q "INSTALL_FAILED_UPDATE_INCOMPATIBLE"; then
      echo "La app anterior (WebView/debug) está firmada con otra llave." >&2
      echo "Desinstala 'com.nortia.app' del teléfono y vuelve a ejecutar la instalación." >&2
    else
      echo "$out" >&2
    fi
    exit 1
  fi
  adb "${adb_args[@]}" shell am start -n com.nortia.app/com.nortia.app.MainActivity >/dev/null
  echo "Nortia instalada y abierta en $serial"
}

command="${1:-install}"
serial="${2:-}"

case "$command" in
  build)
    build_apk
    ;;
  install)
    build_apk
    install_apk "$serial"
    ;;
  publish)
    build_apk
    shift || true
    bash "$ROOT/infra/scripts/android-publish.sh" "$@"
    ;;
  *)
    echo "Uso: $0 {build|install|publish} [serial-de-adb | opciones de publish]" >&2
    exit 1
    ;;
esac
