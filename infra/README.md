# Infraestructura local

Este compose levanta una versión recortada de Supabase para Nortia. Está pensado
para un solo equipo, no para producción.

## Servicios

| Servicio | Imagen | Puerto | Memoria |
| --- | --- | --- | --- |
| `db` | `supabase/postgres:17.6.1.136` | `5432` (solo local) | 1 GB |
| `studio` | `supabase/studio` | vía Kong | 512 MB |
| `realtime` | `supabase/realtime` | vía Kong | 384 MB |
| `auth` | `supabase/gotrue` | vía Kong | 256 MB |
| `storage` | `supabase/storage-api` | vía Kong | 256 MB |
| `kong` | `kong:3.9.5` | `8010` | 256 MB |
| `rest` | `postgrest/postgrest` | vía Kong | 192 MB |
| `meta` | `supabase/postgres-meta` | interno | 192 MB |
| `functions` | `supabase/edge-runtime:v1.80.0` | vía Kong | 256 MB |
| `mailhog` | `mailhog/mailhog` | `1025` SMTP / `8025` web | 64 MB |
| `mail-templates` | `nginx:alpine` | interno | 16 MB |

Total de Supabase: **3.25 GB** (3328 MB). Mailhog y `mail-templates` son
servicios de apoyo y suman **80 MB** aparte. El aumento de 256 MB corresponde a
Edge Functions, aprobado para que el ZIP de exportación tenga memoria suficiente.

## Puertas de entrada

- `http://localhost:8010` → Supabase Studio (con usuario y contraseña).
- `http://localhost:8010/auth/v1` → registro e inicio de sesión.
- `http://localhost:8010/rest/v1` → API de la base de datos.
- `http://localhost:8010/storage/v1` → archivos y fotos.
- `http://localhost:8010/realtime/v1` → avisos en vivo.
- `http://localhost:8010/functions/v1` → funciones Edge.
- `http://localhost:8025` → Mailhog, el buzón local de correo.

## Valhalla (rutas)

El motor de rutas vive en su propio compose, separado del de Supabase:

| Servicio | Imagen | Puerto | Memoria |
| --- | --- | --- | --- |
| `valhalla` | `ghcr.io/valhalla/valhalla-scripted:3.9.3` | `8002` (solo local) | 3 GB de tope; ~90 MB en reposo |

- `valhalla/custom_files/`: extracto OSM, tiles, elevación, `admins.sqlite` y
  `timezones.sqlite`. No se versiona.
- `valhalla/valhalla.json`: configuración generada con `valhalla_build_config`;
  fija las rutas de los tiles, el puerto y los límites de servicio. Los
  perfiles de costing se eligen en cada petición; no hay un flag de “perfiles”.
- Extracto inicial: **Baja California Sur** (~12 MB) desde
  `https://download.openstreetmap.fr/extracts/north-america/mexico/`.
  Cubre La Paz y el resto del estado.
- `build_elevation: "True"`: descarga datos SRTM de Baja Sur (**~640 MB**) para
  calcular el desnivel y para que `use_hills` funcione. Sin elevación, el
  desnivel de caminar/bici se oculta.
- La app usa `walk`, `bike` y `car`. El mapeo de `truck`, `motorcycle` y
  `ebike` ya existe en el cliente compartido, pero esas opciones no están
  activas en la interfaz. `ebike` es `bicycle` con `use_hills=0`.
- Valhalla no manda CORS. La app lo llama por `/valhalla`; el proxy está en
  `apps/web/vite.config.ts`. En un servidor estático habrá que repetirlo.

```bash
pnpm valhalla:up
pnpm valhalla:status
pnpm valhalla:logs
pnpm valhalla:rebuild
pnpm valhalla:down
pnpm valhalla:reset -- --yes
pnpm routing:test
```

Para cambiar de región, edita `tile_urls` en `valhalla/docker-compose.yml`,
borra los datos con `pnpm valhalla:reset -- --yes` y vuelve a arrancar. También
puedes dejar un `.osm.pbf` local en `custom_files/` y quitar `tile_urls`.

## Correo local

Auth envía todo a Mailhog. La plantilla de `volumes/templates/magic-link.html`
muestra el código de 6 dígitos del 2FA. `SMTP_MAX_FREQUENCY=1s` y
`RATE_LIMIT_EMAIL_SENT=100` son valores cómodos para desarrollo; no los uses
tal cual en producción.

## Archivos importantes

- `docker-compose.yml`: los servicios, límites y dependencias.
- `volumes/api/kong.template.yml`: rutas de entrada.
- `volumes/templates/*.html`: plantillas que Auth lee por HTTP.
- `volumes/functions/`: router y funciones Edge (`export-data`, `delete-account`, `send-push`, `notify-user`, `register` y `accept-legal`).
- `volumes/db/*.sql`: preparación inicial de la base (roles, JWT, Realtime).
- `scripts/init.sh`: crea `.env`, genera llaves y contraseñas.
- `scripts/db.sh`: aplica migraciones, resetea, revisa y marca admins.
- `valhalla/docker-compose.yml`: el motor de rutas y su volumen de datos.
- `valhalla/valhalla.json`: configuración de Valhalla (tiles, puerto y límites).
- `scripts/valhalla.sh`: arranca, reconstruye y limpia el motor de rutas.

## Migraciones

- `supabase/migrations/0001_extensions.sql` … `0028_legal_acceptances.sql`:
  el esquema de Nortia, sus índices, triggers, RLS, buckets de Storage,
  semillas, el estado de 2FA/sesiones, el perfil/exportación, las preferencias
  del mapa, las etiquetas de OpenStreetMap, los lugares guardados con fotos, la
  moderación por reportes, los mapas sin conexión, el centro de notificaciones
  con Realtime/push, el changelog con avisos y el flujo legal con reaceptación,
  hash de IP y textos bilingües.
- `supabase/backfill.sql`: crea perfiles y preferencias para cuentas que ya
  existían.
- `supabase/check.sql`: comprueba tablas, RLS, funciones, semillas y Storage.
- `scripts/rls-test.mjs`: prueba RLS y Storage con usuarios temporales.

Comandos:

```bash
pnpm db:migrate
pnpm db:reset
pnpm db:check
pnpm db:rls-test
pnpm db:admin tu@correo.com
```

`0001` se aplica con `supabase_admin` porque PostGIS necesita superusuario;
`0008_storage.sql` también, porque `storage.buckets` y `storage.objects`
pertenecen a `supabase_storage_admin`. El resto se aplica con `postgres`.
`pnpm db:reset` borra solo el esquema `public` y conserva `auth`, `storage`,
`realtime` y las extensiones; la migración de Storage es idempotente.
`supabase db reset` no se usa porque el CLI no está instalado y podría levantar
otro stack.

Los datos se guardan en volúmenes con nombre (`db-data`, `db-config`,
`storage-data`). `pnpm supabase:down` los conserva; `pnpm supabase:reset` los
borra. `pnpm db:reset` solo reconstruye las tablas de la app.

## Funciones Edge

El contenedor `functions` usa `supabase/edge-runtime:v1.80.0`, monta
`volumes/functions` y escucha dentro de Docker en el puerto 9000. Kong publica
`/functions/v1/`. `export-data` y `delete-account` verifican el JWT de la
persona; `send-push` y `notify-user` exigen la llave de servicio y no se llaman
desde el navegador. El borrado usa la clave de servicio solo dentro del
contenedor.

Variables propias en `.env`:

- `DELETION_HASH_SECRET`: clave para hashear el correo en la auditoría.
  `pnpm run setup` la genera si falta.
- `LEGAL_IP_SALT`: sal para `sha256(ip + salt)` en las aceptaciones legales.
  `pnpm run setup` la genera si falta.
- `SITE_URL`: URL pública de la app, usada por `register` para el enlace de
  verificación del correo.
- `EXPORT_MAX_BYTES`: tamaño máximo del ZIP (50 MB por defecto).
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT`: claves con las que
  se firman los avisos push. `pnpm run setup` genera las claves si faltan y
  `VITE_VAPID_PUBLIC_KEY` copia la pública al navegador.
- `pg_net` y `pg_cron`: la migración `0024` los activa. La base avisa a
  `send-push` cuando se inserta un aviso y borra los caducados cada día. La
  llave de servicio que usa ese aviso se guarda en Vault desde `db.sh`.

La tabla `notifications` está en la publicación `supabase_realtime` y usa
`replica identity full` para que el panel reciba inserciones, cambios y
borrados respetando RLS. `send-push` acepta `notification_id` (lo usa el
trigger) o un payload directo con `user_id`, `title`, `body`, `action_url` y
`category`. El trigger `0025` solo llama a la función si
`notification_push_allowed` devuelve `allowed`. La migración `0026` añade
`announcement_reads` y `user_version_seen`; los triggers de `app_versions`
actualizan `current_version` y crean un aviso de categoría `updates` al publicar
una versión estable. `register` crea la cuenta y guarda las aceptaciones legales
con `sha256(ip + LEGAL_IP_SALT)`; `accept-legal` registra la reaceptación. El
navegador no puede escribir `legal_acceptances` directamente. Si cambias las
funciones Edge, reinicia el contenedor; Edge Runtime cachea los trabajadores.

```bash
docker compose --env-file .env -f infra/docker-compose.yml restart functions
```

## Nota sobre las versiones

Las imágenes están fijadas a versiones concretas para que el arranque sea
repetible. En simple: no cambian solas de un día para otro. Cuando queramos
actualizar, lo haremos a propósito y probaremos.
