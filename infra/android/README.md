# Nortia Android nativa

App Android nativa de Nortia: **Kotlin + Jetpack Compose + Material 3**, sin
WebView ni empaquetado de la web dentro del APK. Usa el backend de producción
(`https://nortia.iguzman.com.mx/sb` y `/valhalla`).

## Compilar e instalar

```bash
bash infra/scripts/android.sh build
bash infra/scripts/android.sh install [serial-de-adb]
# o con los scripts de pnpm
pnpm android:apk
pnpm android:install
```

El APK firmado de release queda en:

`infra/android/dist/nortia-android-<versión>.apk`

El `.env.android` de la raíz se genera automáticamente a partir de
`helm/nortia/values.local.yaml` o de `NORTIA_SUPABASE_ANON_KEY`.

## Firma

La llave de release vive fuera del repositorio:

- Keystore: `~/.config/nortia-android/nortia-release.jks`
- Propiedades: `~/.gradle/gradle.properties` (`NORTIA_RELEASE_*`)
- Respaldo local: `~/Documentos/Llaves apk/nortia-android-llave/`

```bash
bash infra/scripts/android-release-key.sh
bash infra/scripts/android-release-key.sh --print
```

Todas las actualizaciones deben firmarse con la misma llave. Si hay una app
anterior firmada con otra llave, hay que desinstalarla una vez antes de instalar
este APK.

## Estructura

- `MainActivity.kt`, `NortiaViewModel.kt`: host Compose, estado central y flujos
  de sesión, lugares, rutas, recorridos, mapas offline, ajustes y seguridad.
- `data/`: Supabase REST/Auth/MFA, Valhalla, Nominatim, Overpass, sesión cifrada
  con Android Keystore, cola offline persistente, GPX y geometría de recorridos,
  ajustes/vehículo/marcador/voz, mapas offline, legal y exportación/eliminación.
- `map/`: MapLibre Native (`MapController`, `NortiaMapView`) y estilos Nortia.
- `ui/`: pantallas Material 3 (mapa, auth, onboarding, lugares/fotos, planificador,
  navegación, recorridos, mapas offline, seguridad, ajustes avanzados, legal,
  novedades y cuenta).
- `service/`: servicio en primer plano para navegación y grabación con pantalla
  apagada (tipo `location`, notificación persistente y wake lock).
- `worker/`: notificaciones locales/periódicas y sincronización de la cola
  offline con WorkManager.
- `assets/styles/`: estilos `mercedes2013`, `dark` y `satellite` adaptados a
  MapLibre Native. `assets/markers/`: presets PNG de marcador.

## Funcionalidad implementada

- Material 3 nativo, paleta Nortia fija, accesibilidad (texto grande, alto
  contraste y reducir animaciones) y sincronización de preferencias.
- Mapa MapLibre Native con estilos Nortia, 3D/3D inmersivo, ubicación y encabezado
  dinámico (`Nortia` sin permiso de ubicación).
- Búsqueda Nominatim, POIs con Overpass y guardado de lugares/fotos. Los POIs
  usan iconos por categoría equivalentes a la web (Lucide en círculo azul
  marino con borde amarillo).
- **Marcadores personales de lugares**: hasta 50 por cuenta con nombre, icono
  integrado y PNG/WebP opcional (64–1024 px, máximo 2 MB, centrado en PNG
  256×256 transparente). Se guardan en `poi_categories` con `user_id`/`image_path`
  y en el bucket privado `markers`, se cachean en el dispositivo para usarlos
  sin conexión y se eligen en el formulario del lugar agrupados como **Mis
  marcadores** (con creación en línea). En el mapa son una capa de símbolos con
  miniaturas circulares por marcador, respetan favorito/pendiente y el perfil de
  color activo, y al tocarlas abren el detalle del lugar. Al eliminar un marcador
  se avisa de cuántos lugares lo usan y esos lugares vuelven al icono genérico.
  La gestión está en Ajustes → **Mis marcadores** y en la cabecera de Mis lugares.
- **Perfiles de color del mapa**: tokens guiados sobre Nortia Design y Noche
  (terreno, agua, edificios, vías, etiquetas, relieve, marcadores de lugares y
  ruta), editor con selector HSV/hex, vista previa, perfiles guardados
  localmente y sincronizados en `user_settings.map_color_profiles` /
  `map_color_profile_id` (migración 0046); la web comparte el mismo contrato
  JSON y la aplicación de estilos.
- Login/registro/verificación/recuperación con Supabase de producción.
- **MFA/2FA**: activación TOTP con QR, verificación en login, códigos de respaldo,
  sesiones abiertas y cierre global de sesiones.
- Planificador Valhalla (caminar, bici, auto, camión con medidas, ebici),
  navegación 2D con voz TTS configurable (idioma/velocidad/volumen/motor),
  progreso, desvío y recálculo. Controles flotantes mínimos sobre el mapa
  (cápsula de maniobra, distancia/ETA y terminar), panel hamburguesa con voz,
  vista de maniobra 2D (dividida 60/40, pantalla completa o desactivada,
  disparador/distancia/duración, ampliar/minimizar) y vista 2D con
  MapSnapshotter + fallback, acercamiento por etapas con precarga, franja de
  carriles, nombres de calles y paleta nocturna. Los estilos
  `maneuver2d.json` y `maneuver2d-dark.json` comparten colores y etiquetas con
  `maneuverStyle.ts` de la web: si cambia uno, actualiza el otro. El marcador del vehículo rota con el rumbo de la
  ruta (o GPS fuera de ruta) y la cámara 2D; el panel hamburguesa también está
  disponible en el mapa base sin ruta (voz, vista de maniobra, notificaciones,
  lugares, recorridos, mapas offline, ajustes y cuenta) y las tarjetas
  inferiores son compactas en horizontal.
- **Recorridos**: grabación con GPS y pantalla apagada, pausa/reanudar/recuperación,
  perfil de elevación, ascenso con histéresis, sincronización local/nube, GPX
  export/import y eliminación.
- **Mapas sin conexión**: catálogo público, zonas personalizadas, cuota por
  perfil, progreso, pausa/reanudación, borrado y sincronización de descargas.
- **Rutas sin conexión**: catálogo de paquetes Valhalla por región, descarga con
  progreso y cancelación, verificación SHA-256, extracción Zstandard/tar y
  almacenamiento local; con conexión se prioriza el Valhalla online para usar
  el grafo más reciente y, sin conexión (o como respaldo si el servidor no
  responde), las rutas dentro de una región instalada se calculan en el
  dispositivo con `valhalla-mobile`. En Ajustes → Rutas sin conexión se pueden
  instalar, actualizar y eliminar paquetes.
- **Cola offline** persistente para lugares, favoritos, fotos, recorridos y
  ajustes, con reintento automático por WorkManager al volver la red.
- **Servicio en primer plano** para navegación y grabación con notificación,
  actualización de indicaciones y funcionamiento con pantalla apagada.
- Ajustes avanzados: mapa 3D e inmersivo, marcador, vehículo/camión/ebici, voz,
  accesibilidad, almacenamiento/caché, sincronización manual.
- Documentos legales nativos con aceptación/reaceptación, novedades/changelog,
  aviso de actualización obligatoria por versión mínima y exportación/eliminación
  de cuenta.

## Actualizador APK interno

- El APK firmado y su metadata se publican en Supabase Storage (bucket público
  `app-releases`) y en `app_versions` mediante:

  ```bash
  pnpm android:publish -- \
    --notes-es "Novedades de la versión" --notes-en "Release notes" \
    --changelog-es-file changelog-es.md --changelog-en-file changelog-en.md \
    [--min-supported-code 3]
  ```

  El script valida la firma, calcula SHA-256/tamaño, sube el APK, actualiza
  `app_versions` y, si se indica, fija el `min_supported_android_version_code`
  en `global_settings`. El panel admin solo muestra la metadata y permite
  ajustar ese umbral; los APK no se suben desde el navegador.
- La app comprueba versiones al abrir/volver a primer plano y por WorkManager
  (`UpdateCheckWorker`). Si hay una versión nueva muestra un diálogo opcional o
  obligatorio (cuando `BuildConfig.VERSION_CODE < min_supported_android_version_code`
  tras una comprobación válida del servidor).
- La descarga se hace en primer plano (`UpdateDownloadService`, tipo `dataSync`)
  con notificación de progreso y verificación de tamaño, SHA-256, paquete,
  `versionCode`, `versionName` y certificado de firma contra la app instalada.
  Después se instala con `FileProvider` y permiso de fuentes desconocidas.
- Las notificaciones del backend (`action: update_android`) y las locales abren
  directamente el actualizador al tocarlas. Los APK se limpian/retienen solo
  mientras son la descarga verificada vigente.

## Informes de cierres inesperados

`CrashReporter` guarda el fallo en el teléfono y `CrashReportWorker` lo envía al
volver a abrir la app. No incluye cuenta, ubicación ni búsquedas, y se apaga en
**Ajustes → Privacidad y ubicación**. Se consultan en el panel, en **Errores**.

Las trazas de la versión publicada están ofuscadas. Al compilar se guarda
`dist/nortia-android-<versión>.mapping.txt` junto al APK: consérvalo, porque sin
él no se pueden leer. Para traducir una traza usa `retrace` del SDK de Android:

```bash
retrace "dist/nortia-android-<versión>.mapping.txt" traza.txt
```

## Idioma (ES/EN)

- Al primer arranque sigue el idioma del sistema (español si no es inglés).
- El selector en Ajustes aplica el cambio al instante y sincroniza
  `user_settings.locale` (también mediante la cola offline).
- Toda la interfaz, errores de API/red, notificaciones, canales de Android,
  documentos legales, versiones/changelog, regiones/categorías, fechas, plurales
  y textos de servicios/workers están localizados. Las peticiones a Valhalla,
  Nominatim y Supabase envían el idioma activo. La voz usa TTS nativo de Android
  (con voz por defecto `en_US` al cambiar a inglés si no se había elegido una).

## Pendiente / limitaciones conocidas

- **FCM real**: requiere proyecto Firebase, `google-services.json` y cuenta de
  servicio; esta versión usa notificaciones in-app + locales/WorkManager.
- **Voz Piper neuronal nativa**: esta versión usa el motor TTS nativo de Android
  (voces del sistema, seleccionables) con preferencias de idioma/velocidad/volumen;
  integrar modelos Piper requiere empaquetar/descargar motor y modelos externos.
