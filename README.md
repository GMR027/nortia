# Nortia

Mapas y navegación simples, con datos libres de OpenStreetMap.
La primera ciudad de prueba es **La Paz, Baja California Sur**.

Esta es la base del proyecto: la casa, la base de datos local y una pantalla mínima
para comprobar que todo respira. Todavía no hay rutas, búsqueda ni voz.

---

## 1. Lo que necesitas

- Linux (probado en tu equipo).
- **Docker** encendido. En simple: el programa que crea las "cajitas" donde viven
  la base de datos y los servicios. Si no lo tienes, instálalo desde
  https://docs.docker.com/engine/install/ (en Ubuntu/Debian también sirve
  `sudo apt install docker.io docker-compose-v2`).
- **Node.js 20 o superior** y **pnpm**. En simple: las herramientas que arman la
  parte visual de la app.

Comprueba que existen:

```bash
docker --version
docker compose version
node --version
pnpm --version
```

---

## 2. Primer arranque, paso a paso

Desde la carpeta del proyecto:

```bash
pnpm install
pnpm setup
pnpm supabase:up
pnpm dev
```

Qué hace cada comando:

| Comando | Qué hace en simple |
| --- | --- |
| `pnpm install` | Descarga las piezas que la app necesita. |
| `pnpm setup` | Crea tu `.env`, inventa contraseñas seguras y te dice cómo entrar a Supabase Studio. |
| `pnpm supabase:up` | Enciende la base de datos y sus servicios. La primera vez descarga imágenes y puede tardar varios minutos. |
| `pnpm dev` | Enciende la app web en `http://localhost:5173`. |

Abre estas dos direcciones:

- **App:** http://localhost:5173
- **Supabase Studio:** http://localhost:8010

Studio pide usuario y contraseña. El usuario es `nortia` y la contraseña aparece
al final de `pnpm setup`; también queda guardada en `.env` como
`DASHBOARD_PASSWORD`.

> El puerto 8010 se eligió porque el 8000 ya lo usa View360 en tu equipo.
> Si algún día quieres cambiarlo, edita `KONG_HTTP_PORT` en `.env` y vuelve a
> correr `pnpm setup`.

---

## 3. Cómo comprobar que funciona

1. **Docker está sano:**

   ```bash
   docker compose --env-file .env -f infra/docker-compose.yml ps
   ```

   Debes ver los servicios `nortia-db`, `nortia-auth`, `nortia-rest`,
   `nortia-realtime`, `nortia-storage`, `nortia-meta`, `nortia-studio` y
   `nortia-kong`. Los que tengan chequeo deben decir `healthy` o `running`.

2. **La API de acceso responde:**

   ```bash
   curl http://localhost:8010/auth/v1/health
   ```

   Debe devolver un texto parecido a `{"name":"GoTrue", ...}`.

3. **Studio abre:** entra a http://localhost:8010, escribe el usuario y la
   contraseña, y verás el panel de Supabase. En **Table Editor** deben aparecer
   las 20 tablas de Nortia.

4. **La app abre:** entra a http://localhost:5173. La primera vez te pedirá
   elegir idioma; elige **Español**. Después debes ver el texto
   **"Nortia está despegando 🚀"**, un fondo oscuro y, abajo a la derecha,
   **"© OpenStreetMap contributors"**.

5. **El crédito lleva al sitio correcto:** haz clic en el crédito y debe abrir
   `openstreetmap.org/copyright` en otra pestaña.

6. **Las pruebas pasan:**

   ```bash
   pnpm test
   pnpm typecheck
   pnpm build
   ```

7. **La prueba de navegador pasa** (abre la app de verdad, revisa el mapa, el
   crédito y el cambio de idioma):

   ```bash
   pnpm test:e2e
   ```

   La primera vez en otro equipo hay que descargar Chromium:

   ```bash
   pnpm test:e2e:install
   ```

8. **El idioma cambia al instante:** en la app, cambia el selector a **English**.
   El título debe pasar a **"Nortia is taking off 🚀"** sin recargar la página.
   Vuelve a **Español** y haz lo mismo en el panel:
   `pnpm dev:admin` → http://localhost:5174.

9. **La base está completa:**

   ```bash
   pnpm db:check
   pnpm db:rls-test
   ```

   `db:check` debe mostrar **20 tablas**, **12 categorías**, **4 ajustes**,
   **5 buckets** y **RLS activo**. `db:rls-test` debe pasar sus **28
   comprobaciones** de seguridad y Storage. En Studio → Table Editor deben
   aparecer todas las tablas.

> El mapa se ve vacío a propósito: todavía no hay tiles (las "fotos" del mapa).
> En la siguiente parte generaremos los de La Paz.

---

## 4. Comandos del día a día

```bash
pnpm dev             # app web en 5173
pnpm dev:admin       # panel en 5174
pnpm supabase:up     # encender Supabase
pnpm supabase:down   # apagar Supabase (no borra datos)
pnpm supabase:logs   # ver qué está pasando
pnpm supabase:reset  # borrar TODO el stack, cuentas y archivos (¡cuidado!)
pnpm db:migrate      # aplicar migraciones pendientes
pnpm db:reset        # borrar y reconstruir solo las tablas de Nortia
pnpm db:check        # revisar tablas, RLS, semillas y Storage
pnpm db:rls-test     # probar RLS y Storage con usuarios temporales
pnpm db:admin tu@correo.com # marcar una cuenta como administradora
pnpm test            # pruebas rápidas (Vitest)
pnpm test:e2e        # prueba la pantalla en un navegador real (Playwright)
pnpm typecheck       # revisar tipos de TypeScript
pnpm build           # compilar para producción
```

`pnpm db:reset` es el comando normal para la base de Nortia: borra las tablas de
la app, pero conserva las cuentas de Auth, Storage y las extensiones.
`pnpm supabase:reset` es más destructivo: borra todos los volúmenes de Docker,
incluidas las cuentas y los archivos. Úsalo solo cuando quieras empezar de cero.

---

## 5. Qué hay dentro

```text
Nortia/
├─ apps/
│  ├─ web/            # la app de mapas (React + Vite + MapLibre)
│  └─ admin/          # el panel del equipo
├─ packages/
│  └─ shared/
│     ├─ src/i18n/    # textos es/en y selector de idioma
│     └─ src/styles/  # tokens oficiales de Nortia
├─ infra/
│  ├─ supabase/
│  │  ├─ migrations/  # 0001–0009
│  │  ├─ backfill.sql # perfiles para cuentas existentes
│  │  └─ check.sql    # revisión del esquema y Storage
│  ├─ scripts/
│  │  ├─ init.sh
│  │  ├─ db.sh        # migrate, reset, check, admin
│  │  └─ rls-test.mjs # prueba RLS y Storage
│  ├─ docker-compose.yml
│  └─ volumes/        # configuración de Supabase
├─ design/
│  ├─ DESIGN.md       # sistema de diseño generado con Stitch
│  └─ README.md       # cómo diseñar pantallas nuevas
├─ apps/web/tailwind.config.ts
├─ apps/admin/tailwind.config.ts
├─ .env.example       # plantilla de configuración
└─ README.md
```

El paquete `shared` usa **Zod** para validar datos. En simple: Zod es un
"revisor" que avisa si un dato viene mal escrito antes de que llegue a la app.
La ciudad inicial ya está validada ahí.

Los textos viven en `packages/shared/src/i18n/es` y `.../en`, separados en
`common`, `auth`, `map`, `settings`, `notifications`, `legal` y `errors`.
Los tokens de color, letra y espacio viven en
`packages/shared/src/styles/tokens.css` y se convierten en clases como
`bg-map-primary` gracias a `tailwind.config.ts`.

---

## 6. Supabase local, sin sustos

Usamos una versión recortada de Supabase: **8 servicios** y un tope total de
**3 GB de memoria**. El servicio extra se llama `meta`; es un pequeño ayudante
que Studio necesita para leer las tablas.

| Servicio | Para qué sirve | Tope |
| --- | --- | --- |
| `db` | Guarda los datos. | 1 GB |
| `studio` | Página para ver y editar la base. | 512 MB |
| `realtime` | Avisos en vivo. | 384 MB |
| `auth` | Registro e inicio de sesión. | 256 MB |
| `storage` | Fotos y archivos. | 256 MB |
| `kong` | Puerta de entrada. | 256 MB |
| `rest` | API automática de la base. | 192 MB |
| `meta` | Ayudante de Studio. | 192 MB |

No hay correos reales en local: el registro queda confirmado automáticamente
(`ENABLE_EMAIL_AUTOCONFIRM=true`). Cuando quieras probar correos de verdad,
cambiaremos esa configuración.

Los datos viven en volúmenes de Docker. Si apagas con `pnpm supabase:down`, no
se pierden. Si usas `pnpm supabase:reset`, sí se borran.

---

## 7. Base de datos y migraciones

Las tablas viven en `infra/supabase/migrations/` y se aplican con:

```bash
pnpm db:migrate
pnpm db:check
```

| Archivo | Contenido |
| --- | --- |
| `0001_extensions.sql` | PostGIS, `pgcrypto` y `uuid-ossp` en el esquema `extensions`. |
| `0002_enums.sql` | Roles, estados, modos de viaje y formatos. |
| `0003_tables.sql` | Las 20 tablas con relaciones y timestamps. |
| `0004_indexes.sql` | Índices normales, únicos, parciales y geográficos. |
| `0005_triggers.sql` | `updated_at`, alta de perfil y preferencias. |
| `0006_functions.sql` | `is_admin()`, `log_admin_action()` y protecciones. |
| `0007_rls.sql` | Reglas de quién puede ver y cambiar cada fila. |
| `0008_storage.sql` | 5 buckets, límites, tipos permitidos y políticas de Storage. |
| `0009_seed.sql` | 12 categorías de POI (incluida recarga EV) y 4 ajustes globales. |

**`pnpm db:reset`** borra y reconstruye **solo** las tablas de Nortia. Conserva
las cuentas de Auth, `storage`, `realtime` y las extensiones; vuelve a crear los
perfiles y preferencias de las cuentas existentes. Pide confirmación; puedes
saltarla con `pnpm db:reset -- --yes`.

Es el equivalente a `supabase db reset` en nuestro Docker propio. El comando
oficial no se usa porque el CLI no está instalado y podría levantar otro Supabase.

**Primer administrador.** Después de registrar tu cuenta:

```bash
pnpm db:admin tu@correo.com
```

Eso cambia `profiles.role` a `admin`. Si haces un reset, los roles se pierden;
las cuentas se conservan y basta con volver a ejecutar el comando.

**RLS (seguridad por fila).** *En simple: son las reglas que deciden qué filas
puede ver o cambiar cada persona.* Cada usuario ve sus perfiles, ajustes,
lugares, fotos, tracks y tickets. El contenido público (categorías, avisos,
legales, regiones y ajustes públicos) lo ve todo el mundo. El admin modera fotos,
reportes, contenido y soporte; los tracks siguen siendo privados.

Las fotos de lugares las decide el dueño: cada foto tiene su ajuste
`photos.visibility`. Las públicas solo se comparten cuando un admin las aprueba;
el bucket `place-photos` sigue privado.

**Buckets de Storage:**

| Bucket | Acceso | Límite | Tipos |
| --- | --- | --- | --- |
| `avatars` | Público; escribe solo el dueño | 500 KB | JPEG, PNG, WebP |
| `place-photos` | Privado; dueño, admin y fotos aprobadas públicas | 2 MB | JPEG, PNG, WebP |
| `track-exports` | Privado; solo el dueño | 10 MB | GPX, GeoJSON, JSON, ZIP |
| `user-exports` | Privado; solo el dueño, 24 h | 100 MB | JSON, CSV, ZIP |
| `markers` | Privado; solo el dueño | 512 KB | PNG, WebP |

Las rutas dentro de los buckets empiezan por el ID de la persona:
`<user_id>/...`. El bucket `user-exports` bloquea la descarga después de 24
horas; el archivo se queda en disco hasta una limpieza futura.

**Verificación:**

```bash
pnpm db:check
pnpm db:rls-test
```

`db:check` debe mostrar **20 tablas**, **RLS activo en las 20**, **12
categorías**, **4 ajustes**, **5 buckets** y **20 políticas de Storage**. En
Studio → **Table Editor** deben aparecer las tablas. También verás
`schema_migrations`: es la libreta interna del sistema de migraciones.

`db:rls-test` crea usuarios temporales A, B y admin, prueba que A no lee los
datos de B, que una cuenta normal no escribe en los documentos legales, que las
fotos privadas no se filtran, que las fotos públicas aprobadas sí se comparten,
que `place-photos` rechaza más de 2 MB, que `markers` rechaza texto y que
`user-exports` bloquea a las 24 horas. Al terminar borra todo. Son **28
comprobaciones**.

---

## 8. Idiomas y diseño

**Idiomas.** La primera visita pregunta si quieres español o inglés. La elección
se guarda en el navegador y se puede cambiar en cualquier momento con el
selector del mapa o del panel. El español es el idioma de respaldo.

- Textos: `packages/shared/src/i18n/es/*.json` y `.../en/*.json`.
- Arranque: `apps/web/src/i18n/index.ts` y `apps/admin/src/i18n/index.ts`.
- Selector: `packages/shared/src/i18n/LocaleSwitcher.tsx`.
- Primera visita: `packages/shared/src/i18n/LocaleGate.tsx`.

Para añadir un texto nuevo, agrégalo a los dos idiomas en el mismo namespace y
úsalo con `useTranslation('map')`, `useTranslation('common')`, etc. En simple:
cada pantalla tiene su propio “cajón” de textos y debe existir en español y en
inglés.

**Diseño.** El sistema **Nortia · Mercedes 2013** está creado en Google Stitch:

- Proyecto: https://stitch.withgoogle.com/projects/12199248311642043325
- Documento local: [`design/DESIGN.md`](design/DESIGN.md)
- Tokens: `packages/shared/src/styles/tokens.css`
- Clases: `bg-map-primary`, `bg-map-surface`, `text-map-text`,
  `text-mercedes-accent`, `border-map-border`, `ring-focus`, etc.

La clave de Stitch **no se usa dentro de la app**. Vive en la configuración del
servidor MCP de tu editor. En `.env` guardamos una copia de referencia:

```env
STITCH_API_KEY=tu-clave-aqui
```

En este equipo la clave del `.env` y la del MCP ya están sincronizadas. Si
cambias de equipo, pega la clave en ambos sitios: `.env` y configuración MCP.

El flujo para una pantalla nueva está en [`design/README.md`](design/README.md).

---

## 9. Si algo no funciona

**Docker no responde**

```bash
sudo systemctl start docker
```

**El puerto 8010 está ocupado**

Cambia `KONG_HTTP_PORT=8011` en `.env`, corre `pnpm setup` y luego
`pnpm supabase:up`.

**Un servicio se reinicia o Studio no abre**

```bash
pnpm supabase:logs
```

Busca la última línea con `error` o `fatal`. Si el problema empezó después de
cambiar contraseñas o llaves, prueba `pnpm supabase:reset` (borra datos).

**Studio pide contraseña y no la recuerdo**

```bash
grep DASHBOARD_PASSWORD .env
```

**El mapa se ve vacío**

Es lo esperado en esta parte: el estilo no tiene tiles todavía. El texto y el
crédito confirman que la app cargó.

**El reset borró mi rol de admin**

Las cuentas se conservan, pero los roles viven en las tablas de Nortia. Vuelve a
ejecutar:

```bash
pnpm db:admin tu@correo.com
```

**Una migración falla o quiero empezar limpio**

```bash
pnpm db:reset
pnpm db:check
```

`pnpm db:reset` borra solo las tablas de Nortia. Si el problema es de volúmenes,
claves o cuentas, `pnpm supabase:reset` borra todo el stack y hay que volver a
configurar. No uses el segundo si quieres conservar tus cuentas.

**¿Por qué no uso `supabase db reset`?**

Porque el CLI de Supabase no está instalado y nuestro Supabase es un Docker
propio. El equivalente es `pnpm db:reset`; hace lo mismo con las tablas de
Nortia sin tocar `auth`, `storage` ni `realtime`.

**Stitch dice "API key not valid"**

La clave del servidor MCP de tu editor no es válida. La app no se ve afectada.
Pega la misma clave que tienes en `.env` dentro de la configuración MCP
(`~/.config/opencode/opencode.json`, cabecera `X-Goog-Api-Key`) y reinicia el
editor si hace falta.

**Veo textos como `map.title` o `common.spanish`**

Falta una traducción o el componente está usando el namespace equivocado. No es
un error visible para una persona usuaria: solo aparece mientras desarrollamos.
Revisa que la clave exista en `es` y en `en`, y que el componente use
`useTranslation('map')` o el namespace que corresponda.

---

## 10. Pruebas y calidad

- **Vitest** prueba la configuración de la ciudad, del mapa y de los idiomas.
  En simple: revisa que los datos clave no se rompan.
- **Playwright** abre la app y el panel en un navegador de verdad y comprueba la
  primera elección de idioma, el cambio español/inglés sin recargar, el mapa y
  el crédito de OpenStreetMap, sin errores en la consola. En simple: es como si
  una persona abriera las dos páginas y revisara que todo esté ahí.
- **`pnpm db:check`** revisa las 20 tablas, RLS, funciones, triggers, semillas,
  buckets y políticas de Storage. En simple: es el control de calidad de la
  base de datos.
- **`pnpm db:rls-test`** crea usuarios temporales y comprueba que A no lee a B,
  que los documentos legales están protegidos, que las fotos privadas no se
  filtran, que las fotos públicas aprobadas sí se comparten, que el límite de
  2 MB se respeta y que el TTL de 24 horas bloquea la descarga. Limpia todo al
  terminar.
- **TypeScript** revisa que los datos tengan el tipo correcto.
- **Zod** revisa los datos en tiempo de ejecución.

---

## 11. Créditos legales

El mapa siempre muestra:

**© OpenStreetMap contributors**
→ https://www.openstreetmap.org/copyright

Más adelante, el botón **i** del mapa tendrá la lista completa: OpenStreetMap,
Valhalla, Wikipedia y Piper.

---

## 12. Git

El proyecto ya tiene sus commits locales. Para conectarlo a GitHub:

```bash
git remote add origin git@github.com:TU-USUARIO/nortia.git
git push -u origin main
```

Usamos **Conventional Commits**. Ejemplos:

```text
feat(web): mostrar el crédito de OpenStreetMap
fix(infra): corregir el puerto de Studio
docs: explicar el primer arranque
```
