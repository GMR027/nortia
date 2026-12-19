#!/usr/bin/env bash
# Crea (una sola vez) la llave de firma de release de Nortia Android.
#
# La llave vive fuera del repositorio:
#   keystore    ~/.config/nortia-android/nortia-release.jks
#   alias       nortia
#   propiedades ~/.gradle/gradle.properties (NORTIA_RELEASE_*)
#
# Igual que en Mi Súper y Cauce: todas las actualizaciones de la app deben
# firmarse con esta misma llave. Si se pierde, habrá que desinstalar la app en
# los teléfonos antes de instalar una build nueva.
set -euo pipefail

KEYSTORE="${NORTIA_RELEASE_STORE_FILE:-${HOME}/.config/nortia-android/nortia-release.jks}"
ALIAS="${NORTIA_RELEASE_KEY_ALIAS:-nortia}"
PROPS="${HOME}/.gradle/gradle.properties"

PROP_STORE_FILE="NORTIA_RELEASE_STORE_FILE"
PROP_STORE_PASSWORD="NORTIA_RELEASE_STORE_PASSWORD"
PROP_KEY_ALIAS="NORTIA_RELEASE_KEY_ALIAS"
PROP_KEY_PASSWORD="NORTIA_RELEASE_KEY_PASSWORD"

print_only=0
for arg in "$@"; do
  case "$arg" in
    --print) print_only=1 ;;
  esac
done

prop_get() {
  [[ -f "${PROPS}" ]] || return 0
  sed -n "s/^$1=//p" "${PROPS}" | sed -n 1p
}

prop_put() {
  local key="$1" value="$2" tmp
  mkdir -p "$(dirname "${PROPS}")"
  touch "${PROPS}"
  chmod 600 "${PROPS}"
  tmp="${PROPS}.tmp.$$"
  { grep -v "^${key}=" "${PROPS}" || true; printf '%s=%s\n' "${key}" "${value}"; } > "${tmp}"
  mv "${tmp}" "${PROPS}"
  chmod 600 "${PROPS}"
}

print_values() {
  echo "Keystore: ${KEYSTORE}"
  echo "Alias: ${ALIAS}"
  echo "Propiedades: ${PROPS}"
  echo "Usa 'bash infra/scripts/android-release-key.sh --print' para ver las contraseñas."
}

if [[ "${print_only}" -eq 1 ]]; then
  echo "Keystore: $(prop_get "${PROP_STORE_FILE}" || true)"
  echo "Alias: $(prop_get "${PROP_KEY_ALIAS}" || true)"
  echo "Store password: $(prop_get "${PROP_STORE_PASSWORD}" || true)"
  echo "Key password: $(prop_get "${PROP_KEY_PASSWORD}" || true)"
  exit 0
fi

if command -v keytool >/dev/null 2>&1; then
  KEYTOOL="keytool"
elif [[ -n "${JAVA_HOME:-}" && -x "${JAVA_HOME}/bin/keytool" ]]; then
  KEYTOOL="${JAVA_HOME}/bin/keytool"
else
  echo "No se encontró keytool. Instala un JDK 17." >&2
  exit 1
fi

saved_store="$(prop_get "${PROP_STORE_FILE}")"
saved_pass="$(prop_get "${PROP_STORE_PASSWORD}")"
saved_alias="$(prop_get "${PROP_KEY_ALIAS}")"
saved_key_pass="$(prop_get "${PROP_KEY_PASSWORD}")"

if [[ -n "${saved_store}" || -f "${KEYSTORE}" ]]; then
  [[ -z "${saved_store}" ]] && saved_store="${KEYSTORE}"
  if [[ ! -f "${saved_store}" ]]; then
    echo "gradle.properties apunta a ${saved_store}, que no existe. Restaura el .jks o borra las propiedades NORTIA_RELEASE_* para crear una llave nueva." >&2
    exit 1
  fi
  if [[ -z "${saved_pass}" || -z "${saved_key_pass}" ]]; then
    echo "Faltan las contraseñas NORTIA_RELEASE_* en ${PROPS}." >&2
    exit 1
  fi
  if ! "${KEYTOOL}" -list -keystore "${saved_store}" -storepass "${saved_pass}" -alias "${saved_alias:-${ALIAS}}" >/dev/null 2>&1; then
    echo "La llave o las contraseñas de ${saved_store} no coinciden." >&2
    exit 1
  fi
  prop_put "${PROP_STORE_FILE}" "${saved_store}"
  prop_put "${PROP_KEY_ALIAS}" "${saved_alias:-${ALIAS}}"
  echo "✓ La llave de firma ya existe: ${saved_store}"
  print_values
  exit 0
fi

password="$(python3 -c 'import secrets; print(secrets.token_hex(24))')"
mkdir -p "$(dirname "${KEYSTORE}")" "$(dirname "${PROPS}")"
chmod 700 "$(dirname "${KEYSTORE}")"

"${KEYTOOL}" -genkeypair \
  -keystore "${KEYSTORE}" \
  -alias "${ALIAS}" \
  -keyalg RSA -keysize 4096 -validity 10000 \
  -storepass "${password}" -keypass "${password}" \
  -dname "CN=Nortia, OU=Android, O=Nortia, L=La Paz, ST=Baja California Sur, C=MX" >/dev/null 2>&1

chmod 600 "${KEYSTORE}"
prop_put "${PROP_STORE_FILE}" "${KEYSTORE}"
prop_put "${PROP_STORE_PASSWORD}" "${password}"
prop_put "${PROP_KEY_ALIAS}" "${ALIAS}"
prop_put "${PROP_KEY_PASSWORD}" "${password}"

# Respaldo local fuera del repo, siguiendo la convención de las demás apps.
BACKUP_DIR="${HOME}/Documentos/Llaves apk/nortia-android-llave"
if [[ -d "$(dirname "${BACKUP_DIR}")" ]]; then
  mkdir -p "${BACKUP_DIR}"
  chmod 700 "${BACKUP_DIR}"
  cp -f "${KEYSTORE}" "${BACKUP_DIR}/nortia-release.jks"
  chmod 600 "${BACKUP_DIR}/nortia-release.jks"
  cat > "${BACKUP_DIR}/CREDENCIALES.txt" <<EOF
Nortia Android · respaldo de la llave de firma
=============================================

Keystore original: ${KEYSTORE}
Alias: ${ALIAS}
Store password: ${password}
Key password: ${password}

Restaurar en esta computadora:
1. Copia nortia-release.jks a ~/.config/nortia-android/nortia-release.jks
2. Agrega a ~/.gradle/gradle.properties:
   NORTIA_RELEASE_STORE_FILE=/home/edgar/.config/nortia-android/nortia-release.jks
   NORTIA_RELEASE_STORE_PASSWORD=${password}
   NORTIA_RELEASE_KEY_ALIAS=${ALIAS}
   NORTIA_RELEASE_KEY_PASSWORD=${password}
3. chmod 600 ~/.config/nortia-android/nortia-release.jks ~/.gradle/gradle.properties

Guarda esta carpeta en un lugar seguro: sin esta llave no se pueden publicar
actualizaciones que Android acepte sobre la app ya instalada.
EOF
  chmod 600 "${BACKUP_DIR}/CREDENCIALES.txt"
  echo "Respaldo creado en: ${BACKUP_DIR}"
fi

echo "✓ Llave de firma creada."
print_values
