#!/usr/bin/env bash
# Publica un APK release firmado de Nortia Android en Supabase Storage y
# registra su metadata en app_versions para el actualizador interno.
#
# Uso:
#   bash infra/scripts/android-publish.sh \
#     --notes-es "..." --notes-en "..." \
#     --changelog-es-file ruta/es.md --changelog-en-file ruta/en.md \
#     [--min-supported-code 2] [--apk ruta.apk]
#
# Requiere la service role de Supabase en NORTIA_SUPABASE_SERVICE_ROLE_KEY o en
# helm/nortia/values.local.yaml (secrets.serviceRoleKey). Nunca imprime la llave.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ANDROID_DIR="$ROOT/infra/android"
PUBLIC_URL="${NORTIA_PUBLIC_URL:-https://nortia.iguzman.com.mx}"
PUBLIC_URL="${PUBLIC_URL%/}"
SUPABASE_URL="${NORTIA_SUPABASE_URL:-${PUBLIC_URL}/sb}"
SUPABASE_URL="${SUPABASE_URL%/}"

VERSION_NAME="$(sed -n "s/.*versionName '\([^']*\)'.*/\1/p" "$ANDROID_DIR/app/build.gradle" | head -1)"
VERSION_CODE="$(sed -n "s/.*versionCode \([0-9]*\).*/\1/p" "$ANDROID_DIR/app/build.gradle" | head -1)"
APK="$ANDROID_DIR/dist/nortia-android-${VERSION_NAME}.apk"
NOTES_ES=""
NOTES_EN=""
CHANGELOG_ES_FILE=""
CHANGELOG_EN_FILE=""
MIN_SUPPORTED_CODE=""
BUCKET="app-releases"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --notes-es) NOTES_ES="${2:-}"; shift 2 ;;
    --notes-en) NOTES_EN="${2:-}"; shift 2 ;;
    --changelog-es-file) CHANGELOG_ES_FILE="${2:-}"; shift 2 ;;
    --changelog-en-file) CHANGELOG_EN_FILE="${2:-}"; shift 2 ;;
    --min-supported-code) MIN_SUPPORTED_CODE="${2:-}"; shift 2 ;;
    --apk) APK="${2:-}"; shift 2 ;;
    -h|--help) sed -n '2,14p' "$0"; exit 0 ;;
    *) echo "Argumento desconocido: $1" >&2; exit 1 ;;
  esac
done

if [[ -z "$VERSION_NAME" || -z "$VERSION_CODE" ]]; then
  echo "No se pudo leer versionName/versionCode de app/build.gradle." >&2
  exit 1
fi
if [[ -z "$NOTES_ES" || -z "$NOTES_EN" ]]; then
  echo "Faltan --notes-es y --notes-en (contenido bilingüe obligatorio)." >&2
  exit 1
fi
if [[ -z "$CHANGELOG_ES_FILE" || -z "$CHANGELOG_EN_FILE" ]]; then
  echo "Faltan --changelog-es-file y --changelog-en-file." >&2
  exit 1
fi
if [[ ! -f "$CHANGELOG_ES_FILE" || ! -f "$CHANGELOG_EN_FILE" ]]; then
  echo "No se encontró algún archivo de changelog." >&2
  exit 1
fi
if [[ -n "$MIN_SUPPORTED_CODE" ]] && { ! [[ "$MIN_SUPPORTED_CODE" =~ ^[0-9]+$ ]] || (( MIN_SUPPORTED_CODE > VERSION_CODE )); }; then
  echo "--min-supported-code debe ser un entero <= versionCode ($VERSION_CODE)." >&2
  exit 1
fi
if [[ ! -f "$APK" ]]; then
  echo "No existe el APK: $APK. Ejecuta antes 'pnpm android:apk'." >&2
  exit 1
fi

if [[ ! -f "${APK%.apk}.mapping.txt" ]]; then
  echo "Aviso: falta ${APK%.apk}.mapping.txt; las trazas de error de esta versión no se podrán leer." >&2
fi

SERVICE_KEY="${NORTIA_SUPABASE_SERVICE_ROLE_KEY:-${SUPABASE_SERVICE_ROLE_KEY:-}}"
if [[ -z "$SERVICE_KEY" ]] && [[ -f "$ROOT/helm/nortia/values.local.yaml" ]]; then
  SERVICE_KEY="$(python3 - "$ROOT/helm/nortia/values.local.yaml" <<'PY'
import re, sys
from pathlib import Path
text = Path(sys.argv[1]).read_text()
m = re.search(r"(?m)^\s+serviceRoleKey:\s*['\"]?([^'\"\n]+?)['\"]?\s*$", text)
print(m.group(1).strip() if m else "")
PY
)"
fi
if [[ -z "$SERVICE_KEY" ]]; then
  echo "Falta la service role de Supabase (NORTIA_SUPABASE_SERVICE_ROLE_KEY o helm/nortia/values.local.yaml)." >&2
  exit 1
fi

# Verificar firma antes de publicar y calcular integridad.
ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
BUILD_TOOLS="$(ls -d "$ANDROID_HOME"/build-tools/* 2>/dev/null | sort -V | tail -1 || true)"
if [[ -n "$BUILD_TOOLS" && -x "$BUILD_TOOLS/apksigner" ]]; then
  "$BUILD_TOOLS/apksigner" verify "$APK"
else
  echo "Aviso: no se encontró apksigner; el APK debe estar firmado igualmente." >&2
fi

SIZE_BYTES="$(stat -c %s "$APK")"
SHA256="$(sha256sum "$APK" | awk '{print $1}')"
OBJECT_PATH="android/nortia-android-${VERSION_NAME}-${VERSION_CODE}.apk"
ENCODED_PATH="$(python3 - "$OBJECT_PATH" <<'PY'
import sys, urllib.parse
print(urllib.parse.quote(sys.argv[1], safe="/"))
PY
)"

echo "Publicando Nortia Android ${VERSION_NAME} (${VERSION_CODE}) · ${SIZE_BYTES} bytes · ${SHA256}"
echo "APK: ${OBJECT_PATH}"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

curl -fsS -X POST "${SUPABASE_URL}/storage/v1/object/${BUCKET}/${ENCODED_PATH}" \
  -H "apikey: ${SERVICE_KEY}" \
  -H "Authorization: Bearer ${SERVICE_KEY}" \
  -H "Content-Type: application/vnd.android.package-archive" \
  -H "x-upsert: true" \
  --data-binary "@${APK}" >"${TMP_DIR}/upload.json"

python3 - "$VERSION_NAME" "$VERSION_CODE" "$NOTES_ES" "$NOTES_EN" "$CHANGELOG_ES_FILE" "$CHANGELOG_EN_FILE" "$OBJECT_PATH" "$SHA256" "$SIZE_BYTES" >"${TMP_DIR}/version.json" <<'PY'
import json, sys
from pathlib import Path
version, code, notes_es, notes_en, fes, fen, path, sha, size = sys.argv[1:10]
payload = {
    "version": version,
    "notes_es": notes_es,
    "notes_en": notes_en,
    "changelog_md": Path(fes).read_text(),
    "changelog_md_en": Path(fen).read_text(),
    "released_at": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(),
    "is_stable": True,
    "android_version_code": int(code),
    "android_apk_path": path,
    "android_apk_sha256": sha,
    "android_apk_size_bytes": int(size),
}
print(json.dumps(payload))
PY

curl -fsS -X POST "${SUPABASE_URL}/rest/v1/app_versions?on_conflict=version" \
  -H "apikey: ${SERVICE_KEY}" \
  -H "Authorization: Bearer ${SERVICE_KEY}" \
  -H "Content-Type: application/json" \
  -H "Prefer: resolution=merge-duplicates,return=minimal" \
  --data-binary "@${TMP_DIR}/version.json" >/dev/null

if [[ -n "$MIN_SUPPORTED_CODE" ]]; then
  curl -fsS -X POST "${SUPABASE_URL}/rest/v1/global_settings?on_conflict=key" \
    -H "apikey: ${SERVICE_KEY}" \
    -H "Authorization: Bearer ${SERVICE_KEY}" \
    -H "Content-Type: application/json" \
    -H "Prefer: resolution=merge-duplicates,return=minimal" \
    --data "{\"key\":\"min_supported_android_version_code\",\"value\":${MIN_SUPPORTED_CODE},\"description\":\"versionCode mínimo de Android que puede seguir usando la app sin actualizar.\",\"is_public\":true}" >/dev/null
fi

# Comprobar que el bucket público sirve el APK recién subido.
HEAD_CODE="$(curl -sS -o /dev/null -w '%{http_code}' -I "${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${ENCODED_PATH}")"
if [[ "$HEAD_CODE" != "200" ]]; then
  echo "El APK se subió pero la URL pública respondió HTTP ${HEAD_CODE}." >&2
  exit 1
fi
echo "✓ Publicado: ${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${ENCODED_PATH}"
echo "✓ app_versions actualizado (dispara el aviso de actualización)."
if [[ -n "$MIN_SUPPORTED_CODE" ]]; then
  echo "✓ min_supported_android_version_code = ${MIN_SUPPORTED_CODE}"
fi
