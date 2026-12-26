# Nortia

Mapas y navegación simples, con datos libres de OpenStreetMap.
La primera ciudad de prueba es **La Paz, Baja California Sur**.

Esta parte incluye el mapa base con estilos Nortia Design, noche y satélite, las
cuentas con verificación por correo, la recuperación de contraseña, el onboarding,
la protección en dos pasos, el perfil con avatar y usuario único, la exportación
de datos y la eliminación de cuenta. También incluye el planificador de rutas
con **Valhalla** y **Nominatim** y la **navegación guiada** con voz, cámara 3D,
recalculo automático de desvíos, vista de maniobra configurable, marcador de
posición personalizable, voz natural offline, mapas sin conexión, rutas sin
conexión con paquetes Valhalla por región, datos sin conexión, recorridos y
ahorro de batería. El planificador
admite **caminar, bici, auto, camión y ebici**; el camión usa altura, peso, ancho
y largo, y el ebici avisa si la ruta supera su autonomía sin bloquearla. No hay
búsqueda general.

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
pnpm run setup
pnpm supabase:up
pnpm dev
```

Qué hace cada comando:

| Comando | Qué hace en simple |
| --- | --- |
| `pnpm install` | Descarga las piezas que la app necesita. |
| `pnpm run setup` | Crea tu `.env`, inventa contraseñas seguras y te dice cómo entrar a Supabase Studio. |
| `pnpm supabase:up` | Enciende la base de datos y sus servicios. La primera vez descarga imágenes y puede tardar varios minutos. |
| `pnpm dev` | Enciende la app web en `http://localhost:5173`. |

Abre estas tres direcciones:

- **App:** http://localhost:5173
- **Supabase Studio:** http://localhost:8010
- **Mailhog (correo local):** http://localhost:8025

Studio pide usuario y contraseña. El usuario es `nortia` y la contraseña aparece
al final de `pnpm run setup`; también queda guardada en `.env` como
`DASHBOARD_PASSWORD`.

Mailhog es el buzón de pruebas: ahí llegan los correos de verificación y de
recuperación de contraseña. No se envía nada a Internet.

> El puerto 8010 se eligió porque el 8000 ya lo usa View360 en tu equipo.
> Si algún día quieres cambiarlo, edita `KONG_HTTP_PORT` en `.env` y vuelve a
> correr `pnpm run setup`.

---

## 3. Cómo comprobar que funciona

1. **Docker está sano:**

   ```bash
   docker compose --env-file .env -f infra/docker-compose.yml ps
   ```

   Debes ver los servicios `nortia-db`, `nortia-auth`, `nortia-rest`,
   `nortia-realtime`, `nortia-storage`, `nortia-meta`, `nortia-studio`,
   `nortia-kong`, `nortia-mailhog`, `nortia-mail-templates` y
   `nortia-functions`. Los que tengan chequeo deben decir `healthy` o
   `running`.

2. **La API de acceso responde:**

   ```bash
   curl http://localhost:8010/auth/v1/health
   ```

   Debe devolver un texto parecido a `{"name":"GoTrue", ...}`.

3. **Studio abre:** entra a http://localhost:8010, escribe el usuario y la
   contraseña, y verás el panel de Supabase. En **Table Editor** deben aparecer
   las 22 tablas de Nortia.

4. **La app abre:** entra a http://localhost:5173. La primera vez te pedirá
   elegir idioma; elige **Español**. Después debes ver las calles de La Paz con
   el estilo Mercedes, el texto **"Nortia está despegando 🚀"** y, abajo a la
   derecha, **"© OpenStreetMap contributors"**. Sin cuenta puedes explorar el
   mapa; **Guardar lugar** te pedirá crear una cuenta. Prueba los controles de
   zoom, la brújula, el botón **3D**, el selector de estilo y **Créditos**.

   **Lugares cercanos.** El botón **Lugares** abre los filtros. Al inicio se
   muestran gasolineras y hospitales; al mover el mapa se buscan lugares de las
   categorías activas. Toca un marcador para ver su ficha, la dirección y los
   botones **Calcular ruta** y **Guardar lugar**. Si tocas un punto sin marcador,
   aparece **Punto seleccionado** con su propia acción **Calcular ruta**. Los
   grupos amarillos con número se abren al acercarte. Los filtros quedan en tu
   cuenta o, si eres invitado, en este navegador. En **Ajustes → Mapa** puedes
   cambiar el **Tamaño de marcadores** de 0.5× a 2.0× para los lugares guardados
   y los sitios cercanos.

   **Mis lugares.** Con una cuenta verificada, el enlace **Mis lugares** del
   mapa abre la lista. **Nuevo lugar** permite elegir el punto en un mini-mapa,
   añadir hasta 10 fotos y guardar. Desde la ficha de un POI, **Guardar lugar**
   abre el formulario con los datos ya rellenados. En **Mis marcadores** puedes
   crear marcadores propios con nombre, icono o imagen y usarlos en tus lugares.
   Los lugares favoritos se ven en dorado en el mapa.

   **Rutas.** El botón **Ruta** abre el planificador. Busca un origen y un
   destino con autocompletado, o pulsa el **pin** de cada campo y **marca el
   punto directamente en el mapa**. Si llegas desde **Calcular ruta** en la
   ficha de un lugar o en un punto marcado, el origen se rellena con **Mi
   ubicación** y la ruta se calcula sola; si el GPS no está disponible, puedes
   escribir el origen o marcarlo en el mapa. Elige **Caminar**, **Bici**, **Auto**,
   **Camión** o **Ebici**, añade hasta 3 paradas intermedias y pulsa **Calcular
   ruta**. La línea se dibuja en verde (caminar), azul claro (bici), azul oscuro
   (auto), ámbar oscuro (camión) o verde azulado (ebici). En auto y camión puedes
   evitar peajes/autopistas; las alternativas son solo para auto. En
   caminar/bici/ebici se muestra el desnivel. El camión usa las medidas de
   **Ajustes → Vehículo**. Si eliges ebici y la ruta supera la autonomía, verás
   un aviso, pero puedes continuar. No hay consumo de gasolina ni batería.

   **Navegación.** Pulsa **Iniciar navegación** en el resumen. La cámara sigue
   al usuario en 3D; si mueves el mapa, se desfija y aparece **Seguir**. La
   tarjeta superior muestra la próxima maniobra, la distancia y la vía actual;
   la barra inferior muestra la llegada, la distancia restante, la voz y
   **Terminar**. La voz anuncia cada maniobra con una antelación que depende de
   la velocidad, y se puede silenciar. Si la maniobra siguiente llega enseguida,
   aparece debajo con **Luego**. En auto y camión se ve la velocidad y, cuando
   el mapa lo conoce, el límite de la vía; al superarlo en más de 5 km/h el
   indicador cambia de color. Sin dato no se estima ningún límite.
   Cada 10 s se comprueba el desvío; si te alejas más de 50 m, recalcula solo
   desde tu posición. El botón **Recalcular** sigue disponible. El GPS baja a
   una lectura cada 3 s en rectas para ahorrar batería.

   **Vista de maniobra.** Con la configuración inicial aparece en **todas las
   maniobras** a **200 m**, en vista **dividida automática** (arriba/abajo en
   móvil y lado a lado en escritorio). Muestra glorietas, carriles, túneles,
   puentes o un giro genérico. En **Ajustes → Navegación** puedes cambiarla a
   pantalla completa, desactivarla, elegir su posición, activarla solo en
   maniobras complejas o solo manualmente, ajustar la antelación entre 100 y
   1000 m y elegir si se queda hasta pasar la maniobra o se oculta a los 3 o 5
   segundos. En pantalla completa, **Ver mapa** muestra el mapa durante 3 s y
   vuelve sola a la vista. La escena se acerca al cruce por
   etapas y se oscurece con el estilo Noche. Si la ruta trae carriles, una
   franja los muestra: ámbar el recomendado, con contorno los posibles y
   atenuados los no válidos.

   **Marcador.** En **Ajustes → Marcador** elige flecha, auto, camioneta, moto,
   bici, camión, peatón o un PNG/WebP propio de hasta 512 KB con transparencia.
   Ajusta el ancla, la escala y si gira con la dirección durante la navegación.
   El marcador muestra un halo de precisión y, en modo noche, una sombra blanca.
   El PNG personalizado se cachea en el dispositivo para seguir viéndose si se
   corta la red con la app ya abierta.

   **Voz.** En **Ajustes → Voz** elige entre **es-MX**, **es-ES** y **en-US**,
   ajusta volumen y velocidad, y prueba la voz antes de guardar. La primera vez
   hay que descargar el modelo de la voz elegida (unos **60 MB**); después se
   guarda en el dispositivo y funciona sin internet con la app abierta. Durante
   la navegación se anuncian las maniobras unos **60 s**, **20 s** y **4 s**
   antes, con frases como “En 300 metros, gira a la derecha…”.

   **Mapas sin conexión.** En **Ajustes → Sin conexión** descarga zonas completas
   (La Paz, Los Cabos, Baja California Sur o un rectángulo dibujado por ti).
   Cada zona guarda teselas vectoriales, satélite, relieve y etiquetas en este
   dispositivo. La cuota es de **200 MB** en perfil rápido, **500 MB** en
   equilibrado y **1 GB** en detallado; una región no puede superar **500 MB**.
   Sin internet, el mapa cambia solo al modo offline y muestra el banner
   **“Modo offline activo”**. Al recargar, el service worker de la PWA abre la
   app y el mapa desde la caché.

   **Rutas sin conexión.** En **Ajustes → Rutas sin conexión** descarga el
   paquete de Valhalla de cada región (Colorado, Baja California Sur, Ciudad de
   México, Jalisco y Nuevo León). Cada paquete se guarda en el dispositivo y se
   verifica con SHA-256. Con conexión la ruta se calcula siempre con Valhalla
   online para usar el grafo más reciente. Sin conexión, cuando el origen y el
   destino caen dentro de una región instalada, la ruta se calcula en el
   dispositivo: en web con `@adret-maps/valhalla-wasm` en un Web Worker y en
   Android con `valhalla-mobile`; si el servidor no responde, el paquete
   instalado también sirve de respaldo. Sin paquete instalado y sin conexión se
   muestra un aviso para descargar el paquete de la zona. Sin red se respeta el
   orden manual de las paradas.

   **Datos sin conexión.** Los lugares creados sin internet se guardan en el
   dispositivo y se suben al reconectar. Las fotos añadidas a un lugar existente
   también se encolan; si una subida falla, se reintenta al volver la red. Cada
   foto puede marcarse como **Solo local**, de modo que se queda en el
   dispositivo y nunca se sube. La barra superior muestra **“N pendientes”** y
   abre un panel con **Sincronizar ahora** y el aviso de que, si borras la app o
   los datos del navegador antes de sincronizar, esas fotos se pierden.
   TanStack Query guarda en IndexedDB los lugares, categorías y ajustes para que
   la lista y el detalle sigan visibles sin red.

   **Recorridos.** En **Recorridos** ves tus caminatas, paseos y rutas. El
   botón **Grabar recorrido** abre `/tracks/record`, donde puedes pausar,
   reanudar y detener. La grabación usa GPS adaptativo: precisión alta al girar
   y `enableHighAccuracy: false` con `maximumAge: 3000` en rectas para ahorrar
   batería. Si no hay internet, el recorrido se guarda en el dispositivo y se
   sincroniza al reconectar. La lista muestra distancia, duración, ascenso,
   fecha y estado **Pendiente / Sincronizado**. El detalle `/tracks/:id`
   incluye el trazado coloreado por pendiente, un gráfico de elevación y la
   exportación a GPX. En `/tracks/import` puedes importar un `.gpx`, revisar sus
   estadísticas y guardarlo como recorrido.

   **Panel de administración.** `pnpm dev:admin` abre el panel en el puerto
   5174. Solo entran cuentas con `profiles.is_admin`; una cuenta normal se
   desconecta y ve un aviso. El **Resumen** muestra usuarios totales, activos en
   7 días, lugares, fotos, recorridos y tickets abiertos. **Usuarios** permite
   buscar, ver el detalle con sus conteos, activar Premium y eliminar cuentas.
   El **super-admin** puede además promover o degradar administradores; un admin
   normal no puede cambiar roles ni borrar a otro admin. **Contenido** gestiona
   documentos legales con Markdown y preview, avisos, versiones publicables,
   regiones offline y categorías. **Moderación** atiende fotos pendientes o
   reportadas, reportes abiertos y actualiza el estado al aprobar, rechazar u
   ocultar. **Tickets** permite asignar, cambiar estado y responder al usuario.
   **Usuarios** también puede banear cuentas normales de forma temporal o
   permanente, con motivo. **Auditoría** muestra `admin_audit_log` con filtros
   por acción, entidad y fecha. **Errores** agrupa los fallos que informan la
   web, el panel y Android, con filtros por app y versión, y permite marcarlos
   como resueltos.

   **Informes de errores.** Se guardan solo en la base de Nortia. No llevan
   cuenta, ubicación ni búsquedas, y se apagan en **Ajustes → Privacidad**. Se
   borran a los 90 días. Si una pantalla falla al dibujarse, la app ofrece
   **Reintentar** y **Volver al mapa**; si falla la vista de maniobra, se oculta
   y la navegación continúa.

   **Soporte por mensajes.** Sin correo: todo ocurre en la app. En `/support`
   escribes tu primer mensaje (asunto, categoría, hasta 2000 caracteres y un
   adjunto opcional de hasta 10 MB en el bucket privado `_support`) y sigues la
   conversación en `/support/tickets`. En Android está en **Ajustes → Soporte**.
   Las cuentas `admin` y `super_admin` reciben un aviso por cada mensaje y
   contestan desde la **Bandeja de soporte** (`/support/inbox` en la web,
   **Ajustes → Bandeja de soporte** en Android) o desde **Tickets** en el panel.

   **PWA instalable.** Nortia incluye manifest, iconos con el logotipo
   definitivo (monograma N dorado, ruta cian y wordmark NORTIA), service worker
   Workbox y `autoUpdate`. En **Ajustes → Acerca de** aparece **Instalar Nortia** cuando
   Chrome o Edge ofrecen `beforeinstallprompt`; en iPhone/iPad se muestran los
   pasos para **Añadir a pantalla de inicio**. Instalada abre en ventana
   standalone y el shell sigue disponible sin conexión. La app detecta
   `isPWA`, `isMobile` e `isDesktop` para adaptar el aviso. Para probarla como
   instalación real, ejecuta `pnpm build` y abre el preview de `@nortia/web`
   en Chrome o Edge.

   **Notificaciones.** La campana del mapa muestra los avisos sin leer y se
   actualiza sola cuando llega uno nuevo. El panel agrupa por fecha y filtra
   por categoría; cada aviso se puede leer y hay un botón para marcar todas
   como leídas. En **Ajustes → Notificaciones** elige las categorías, activa el
   push de este dispositivo y configura el horario de silencio. El push respeta
   las categorías activas, el interruptor general y el silencio; al pulsar una
   notificación se abre su ruta. Los avisos se conservan **30 días**.

   **Avisos y novedades.** Si publicas un aviso activo, aparece en la parte
   superior del mapa y de Ajustes; **Ver más** abre `/announcements` y
   **Descartar** lo guarda. `/whats-new` muestra el changelog de las versiones
   estables y marca la más reciente como vista. Si la versión instalada baja de
   `min_supported_version`, la app queda bloqueada por el modal de
   actualización.

5. **El correo de registro funciona:** entra a **Crear cuenta**, usa un correo
   terminado en `@nortia.local` (por ejemplo `prueba@nortia.local`) y una
   contraseña de al menos 10 caracteres, con una mayúscula y un número. Verás
   **"Revisa tu correo"**. Abre http://localhost:8025, entra al mensaje y haz
   clic en el enlace de confirmación. La app te llevará al onboarding y, al
   terminar, al mapa.

   **Opcional: protección en dos pasos.** En el mapa entra a **Seguridad**.
   Puedes activar un código por correo o una app de autenticación. Si eliges la
   app, se muestran 8 códigos de respaldo de un solo uso. La próxima vez que
   entres, la app pedirá el segundo paso. En **Dispositivos conectados** puedes
   cerrar todas las sesiones.

   **Opcional: perfil y datos.** En **Ajustes → Perfil** cambia tu nombre,
   usuario único, foto e idioma. La foto se recorta a 400 × 400. En
   **Ajustes → Vehículo** tiene un selector de unidad sincronizado con el
   planificador: **Camión** guarda las medidas (altura, peso, ancho y largo) y
   **Ebici** la autonomía; **Caminar**, **Bici** y **Auto** usan el perfil
   estándar. En **Ajustes → Navegación** configura la
   vista de maniobra, en **Ajustes → Marcador** tu icono de posición, en
   **Ajustes → Voz** la voz de las indicaciones y en **Ajustes → Sin conexión**
   las zonas de mapa descargadas. En **Ajustes → Zona de peligro** puedes
   descargar un ZIP con tus datos (válido 24 horas) o eliminar tu cuenta
   escribiendo `ELIMINAR` y confirmando.

6. **El crédito lleva al sitio correcto:** haz clic en el crédito y debe abrir
   `openstreetmap.org/copyright` en otra pestaña.

7. **El motor de rutas está sano:**

   ```bash
   pnpm valhalla:up
   curl http://localhost:8002/status
   pnpm routing:test
   ```

   El primer arranque descarga el extracto de **Baja California Sur** (~12 MB)
   y construye los tiles; puede tardar unos minutos. `routing:test` comprueba
   los cinco modos activos, el desnivel en caminar/bici, el reordenamiento de
   tres paradas, la consulta de túneles/puentes y una isocrona.

8. **Las pruebas pasan:**

   ```bash
   pnpm test
   pnpm typecheck
   pnpm build
   ```

9. **La prueba de navegador pasa** (abre la app de verdad, revisa el mapa, los
   lugares, los filtros, el crédito, el cambio de idioma, el registro con
   Mailhog, el aviso para invitados, la recuperación de contraseña, el 2FA y las
   sesiones):

   ```bash
   pnpm test:e2e
   ```

   La primera vez en otro equipo hay que descargar Chromium:

   ```bash
   pnpm test:e2e:install
   ```

10. **El idioma cambia al instante:** en la app, cambia el selector a **English**.
   El título debe pasar a **"Nortia is taking off 🚀"** sin recargar la página.
   Vuelve a **Español** y haz lo mismo en el panel:
   `pnpm dev:admin` → http://localhost:5174.

11. **La base está completa:**

   ```bash
   pnpm db:check
   pnpm db:rls-test
   ```

   `db:check` debe mostrar **22 tablas**, **12 categorías**, **5 ajustes**,
   **7 buckets** y **RLS activo**. `db:rls-test` debe pasar sus **206
   comprobaciones** de seguridad y Storage. En Studio → Table Editor deben
   aparecer todas las tablas.

> Las calles, las etiquetas y el satélite se piden a OpenFreeMap y EOX. Los
> lugares se piden a **Overpass API**. Usan datos libres y no piden clave, pero
> **necesitan internet**. El relieve usa los tiles públicos de AWS Terrain.
> Cuando generemos los tiles locales de La Paz, el mismo estilo podrá apuntar a
> ellos sin cambiar la interfaz.
>
> **En simple:** Overpass es como un bibliotecario de OpenStreetMap: le pides
> los lugares de una zona y devuelve la lista. A veces está ocupado; la app
> prueba otra biblioteca pública y, si ninguna responde, muestra un aviso
> amable sin errores técnicos.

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
pnpm db:admin tu@correo.com # marcar una cuenta como administradora (la primera es super-admin)
pnpm valhalla:up     # encender el motor de rutas
pnpm valhalla:down   # apagar Valhalla (no borra los tiles)
pnpm valhalla:status # ver la versión y la fecha de los tiles
pnpm valhalla:logs   # ver el build y las peticiones
pnpm valhalla:rebuild # reconstruir los tiles desde el extracto
pnpm valhalla:reset -- --yes # borrar extracto, tiles y elevación
pnpm routing:test    # probar rutas, desnivel, TSP e isocrona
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
│  │  └─ src/features # auth, onboarding, mapa, lugares, rutas, navegación, seguridad y perfil
│  └─ admin/          # el panel del equipo
├─ e2e/               # pruebas de navegador (Playwright)
├─ packages/
│  └─ shared/
│     ├─ src/i18n/    # textos es/en y selector de idioma
│     ├─ src/routing/ # cliente de Valhalla (rutas, TSP e isocronas)
│     └─ src/styles/  # tokens oficiales de Nortia
├─ infra/
│  ├─ valhalla/       # motor de rutas, configuración y datos locales
│  ├─ supabase/
│  │  ├─ migrations/  # 0001–0028
│  │  ├─ backfill.sql # perfiles para cuentas existentes
│  │  └─ check.sql    # revisión del esquema y Storage
│  ├─ scripts/
│  │  ├─ init.sh
│  │  ├─ db.sh        # migrate, reset, check, admin
│  │  ├─ valhalla.sh  # up, down, logs, rebuild y reset de rutas
│  │  └─ rls-test.mjs # prueba RLS y Storage
│  ├─ docker-compose.yml
│  └─ volumes/        # configuración de Supabase, plantillas y funciones Edge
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
`common`, `auth`, `map`, `places`, `routing`, `navigation`, `settings`,
`notifications`, `legal` y `errors`.
Los tokens de color, letra y espacio viven en
`packages/shared/src/styles/tokens.css` y se convierten en clases como
`bg-map-primary` gracias a `tailwind.config.ts`.

---

## 6. Supabase local, sin sustos

Usamos una versión recortada de Supabase: **9 servicios de Supabase** y un tope
total de **3.25 GB (3328 MB)**. El servicio `meta` es un pequeño ayudante que
Studio necesita para leer las tablas; `functions` ejecuta las exportaciones y el
borrado de cuenta. **Mailhog** y **mail-templates** son aparte: reciben los
correos y sirven la plantilla del código; usan 80 MB en total.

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
| `functions` | Exportación ZIP, borrado de cuenta, borrado administrativo y baneos. | 256 MB |
| `mailhog` | Recibe los correos de registro, recuperación y 2FA. | 64 MB |
| `mail-templates` | Sirve la plantilla del código por correo. | 16 MB |

No hay correos reales en local: **Mailhog** los guarda en
http://localhost:8025. El registro requiere confirmar el correo
(`ENABLE_EMAIL_AUTOCONFIRM=false`). GoTrue habla con Mailhog en
`mailhog:1025` sin usuario ni contraseña, porque Mailhog no usa TLS en local.
Los enlaces de verificación pasan por Kong (`http://localhost:8010/verify`) y
vuelven a la app (`http://localhost:5173/verify`). El código de 6 dígitos del
2FA usa la plantilla de `infra/volumes/templates/magic-link.html`. En local
bajamos la espera entre correos a **1 segundo** (`SMTP_MAX_FREQUENCY=1s`) para
poder probar el flujo sin esperar; en producción debe volver a un valor seguro.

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
| `0008_storage.sql` | 5 buckets iniciales, límites, tipos permitidos y políticas de Storage. |
| `0009_seed.sql` | 12 categorías de POI (incluida recarga EV) y 4 ajustes globales. |
| `0010_onboarding.sql` | `profiles.onboarded_at`: cuándo terminó el onboarding cada persona. |
| `0011_security.sql` | Método de 2FA en `user_settings` y función segura para listar sesiones. |
| `0012_profile_exports.sql` | `profiles.username` único, disponibilidad de usuario y exportación de datos. |
| `0013_map_preferences.sql` | Preferencias `map_style`, relieve y 3D en `user_settings`. |
| `0014_poi_layers.sql` | Etiquetas OSM por categoría y filtros activos en `user_settings.active_layers`. |
| `0015_saved_places_photos.sql` | Etiquetas de lugares, fotos con borrado suave y reportes con `source`. |
| `0016_export_places_photos.sql` | Exportación con etiquetas de lugares y fotos ocultas. |
| `0017_moderation_enums.sql` | Estado `flagged`, motivos de desnudos/violencia, reportes resueltos y avisos de foto. |
| `0018_moderation_triggers.sql` | Trigger de 3 reportes y aviso al dueño cuando se rechaza una foto. |
| `0019_vehicle_profiles.sql` | `user_settings.vehicle_profile` (jsonb) para camión y ebici. |
| `0020_junction_view.sql` | `user_settings` para la vista de maniobra: modo, posición, activación, antelación y duración. |
| `0021_marker_settings.sql` | Enums y columnas del marcador: preset, PNG privado, ancla, escala y rotación. |
| `0022_voice_settings.sql` | Voz, volumen y velocidad de las indicaciones en `user_settings`. |
| `0023_offline_maps.sql` | Regiones públicas y privadas, bbox, zooms, cuota de 500 MB y semilla de cuatro zonas. |
| `0024_notifications.sql` | Centro de notificaciones: categorías, caducidad de 30 días, preferencias, Realtime, push y limpieza diaria. |
| `0025_push_dispatch_guard.sql` | El trigger solo encola push si las preferencias, la categoría y el silencio lo permiten. |
| `0026_announcements_changelog.sql` | Lecturas de avisos, versiones vistas, changelog bilingüe y aviso automático al publicar una versión estable. |
| `0027_legal_types.sql` | Añade `legal_notice` al tipo de documento legal. |
| `0028_legal_acceptances.sql` | Reaceptación, hash de IP, textos legales bilingües y bloqueo de escritura directa de aceptaciones. |
| `0029_settings_shell.sql` | Accesibilidad (`a11y_*`), consentimiento de ubicación y visibilidad privada/pública del perfil. |
| `0030_marker_limits_storage.sql` | Escala del marcador 0.5–2.0 y bucket `markers` de 2 MB. |
| `0031_track_elevation.sql` | `tracks.ascent_m`, perfil de elevación y exportación actualizada. |
| `0032_admin_roles.sql` | Añade el rol `super_admin` al enum de roles. |
| `0033_admin_dashboard.sql` | `is_premium`, `is_admin` generado, funciones seguras del panel, protección de rol/Premium y primer super-admin. |
| `0034_admin_content_moderation.sql` | Respuestas de tickets, RPCs de moderación/tickets, versión legal única y auditoría del contenido. |
| `0035_user_bans.sql` | Baneo temporal/permanente, motivo y campos de baneo en la lista y el detalle de usuarios. |
| `0036_support_enums.sql` | Añade las categorías `bug` y `feature` a los tickets. |
| `0037_support.sql` | Número de ticket, adjuntos `_support`, RPCs de soporte, lectura de respuestas y aviso al resolver. |
| `0038_marker_car_presets.sql` | Añade los presets `car_blue_coupe`, `car_red_coupe` y `suv_blue` al enum `marker_preset`. |
| `0039_marker_bike_moto_presets.sql` | Añade los presets `bike_basket`, `bike_green`, `bike_black`, `moto_white`, `scooter_yellow` y `scooter_blue`. |
| `0040_map_marker_size.sql` | `user_settings.map_marker_size` (0.5–2.0, por defecto 1.0) para el tamaño de los marcadores de lugares. |
| `0047_personal_place_markers.sql` | Marcadores personales en `poi_categories` (`user_id`, `image_path`, slug `personal-*`), RLS de aislamiento y exportación con `place_markers`. |
| `0048_track_waypoints.sql` | Puntos marcados (`waypoints`) en `tracks` y su inclusión en la exportación de datos. |
| `0049_security_hardening.sql` | Segundo paso exigido en la base, consentimiento de ubicación apagado por defecto, purga de exportaciones e índices. |
| `0050_mfa_storage.sql` | Segundo paso exigido también en los archivos privados. |
| `0051_support_chat.sql` | Conversaciones de soporte, avisos al equipo, lectura y bandeja; se incluyen en la exportación de datos. |
| `0052_legal_support_contact.sql` | Textos legales 1.1: el contacto pasa a ser el soporte de la app. |
| `0053_client_errors.sql` | Errores de las apps agrupados por huella, con tope por hora, lectura solo para administración y borrado a los 90 días. |
| `0054_privacy_error_reports_draft.sql` | Privacidad 1.2 con los informes de errores. Se instala **inactiva** y se activa en el panel (**Contenido → Legal**); todas las cuentas deben aceptarla de nuevo. En producción está activa desde el 25 de diciembre de 2026. |
| `0055_function_privileges.sql` | Permisos de funciones iguales en cualquier instalación: cierra las internas que una instalación nueva dejaba abiertas. |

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

La primera cuenta marcada se convierte en **super-admin** y las siguientes en
**admin**. El super-admin puede cambiar roles desde **Usuarios**; un admin
normal puede gestionar Premium y borrar cuentas que no sean administradoras.
Si haces un reset, los roles se pierden, las cuentas se conservan y basta con
volver a ejecutar el comando.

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
| `markers` | Privado; solo el dueño | 2 MB | PNG, WebP |
| `_support` | Privado; dueño y admin | 10 MB | JPEG, PNG, WebP, PDF, texto |

Las rutas dentro de los buckets empiezan por el ID de la persona:
`<user_id>/...`. El bucket `user-exports` bloquea la descarga después de 24
horas; el archivo se queda en disco hasta una limpieza futura.

**Verificación:**

```bash
pnpm db:check
pnpm db:rls-test
```

`db:check` debe mostrar **22 tablas**, **RLS activo en las 22**, **12
categorías**, **5 ajustes**, **7 buckets** y **27 políticas de Storage**. En
Studio → **Table Editor** deben aparecer las tablas. También verás
`schema_migrations`: es la libreta interna del sistema de migraciones.

`db:rls-test` crea usuarios temporales A, B, C y admin, prueba que A no lee los
datos de B, que una cuenta normal no escribe en los documentos legales, que las
fotos privadas no se filtran, que las fotos públicas aprobadas sí se comparten,
que tres reportes sin resolver marcan la foto como `flagged`, que una foto
`flagged` deja de ser pública, que el rechazo crea un aviso, que `place-photos`
rechaza más de 2 MB, que `markers` rechaza texto, que A puede descargar su
marcador y B no, que A crea un marcador personal con su imagen y B no lo lee,
edita ni borra, que un marcador personal exige slug `personal-*` y una ruta de
imagen en la carpeta de su dueño, que al eliminarlo sus lugares quedan sin
marcador, que `user-exports` bloquea a las 24 horas, que el perfil de
vehículo es privado, que los ajustes de vista de maniobra también lo son, que
la escala del marcador está entre 0.5 y 2.0, que las zonas privadas de mapas
solo las ve su dueño, que las descargas sin conexión están aisladas por
usuario, que los avisos y preferencias son privados y que la función de push
respeta categoría, silencio e interruptor general. Al terminar borra todo. Son
**206 comprobaciones**.

---

## 8. Cuentas, correo y rutas

**Rutas de la app:**

| Ruta | Quién entra | Qué hace |
| --- | --- | --- |
| `/map` | Todo el mundo | Mapa principal. Sin cuenta se puede explorar. |
| `/announcements` | Todo el mundo | Historial de avisos; las cuentas guardan lectura y descartes. |
| `/whats-new` | Todo el mundo | Changelog de versiones; las cuentas guardan lo que ya vieron. |
| `/legal/:type` | Todo el mundo | Términos, privacidad, cookies y aviso legal, con historial de versiones. |
| `/navigate` | Sesión de navegación | Navegación guiada y vista de maniobra. |
| `/places` | Cuenta verificada | Lista de lugares guardados, favoritos y pendientes de subir. |
| `/places/markers` | Cuenta verificada | Marcadores personales con icono o imagen para los lugares guardados. |
| `/places/new` | Cuenta verificada | Crear un lugar con mini-mapa y fotos. |
| `/places/:id` | Dueño del lugar | Detalle, galería, edición y borrado. |
| `/places/:id/edit` | Dueño del lugar | Editar los datos del lugar. |
| `/tracks` | Cuenta verificada | Lista de recorridos locales y sincronizados. |
| `/tracks/record` | Cuenta verificada | Grabar con pausa, reanudación, elevación y ahorro de batería. |
| `/tracks/import` | Cuenta verificada | Importar GPX con validación, resumen y guardado offline. |
| `/tracks/:id` | Cuenta verificada | Detalle con polyline por pendiente, perfil de elevación y exportación GPX. |
| `/register` | Sin cuenta | Crear cuenta con correo y contraseña. |
| `/verify` | Sin verificar | Explica el correo, reenvía el enlace y recibe la confirmación. |
| `/login` | Sin cuenta | Entrar. |
| `/login/2fa` | Contraseña correcta | Pedir el código de la app, del correo o un código de respaldo. |
| `/forgot-password` | Sin cuenta | Pedir un enlace de recuperación. |
| `/reset-password` | Enlace válido | Crear una contraseña nueva. |
| `/onboarding` | Cuenta verificada | Idioma, ubicación, rendimiento y cierre. |
| `/settings` | Cuenta verificada | Shell con barra lateral, menú móvil y todas las secciones. |
| `/settings/profile` | Cuenta verificada | Nombre, usuario único, avatar de 400 × 400 e idioma. |
| `/settings/map` | Cuenta verificada | Estilo del mapa, tamaño de marcadores y relieve. |
| `/settings/navigation` | Cuenta verificada | Redirige a la vista de maniobra. |
| `/settings/navigation/view` | Cuenta verificada | Vista de maniobra con preview, modo, posición, activación, antelación y duración. |
| `/settings/voice` | Cuenta verificada | Voz, descarga de modelos, volumen y velocidad. |
| `/settings/offline` | Cuenta verificada | Zonas descargadas, cuota, progreso y rectángulo personalizado. |
| `/settings/route-packs` | Cuenta verificada | Catálogo, descarga, actualización y borrado de paquetes Valhalla para rutas sin conexión. |
| `/settings/storage` | Cuenta verificada | Uso real de fotos y mapas descargados, cuota y accesos para gestionar. |
| `/settings/marker` | Cuenta verificada | Redirige a los ajustes del marcador dentro de Navegación. |
| `/settings/navigation/marker` | Cuenta verificada | Presets, preview animado, ancla, escala 0.5–2.0, rotación e imagen personalizada. |
| `/settings/security` | Cuenta verificada | Activar 2FA, ver códigos de respaldo y cerrar sesiones. |
| `/settings/notifications` | Cuenta verificada | Categorías, push por dispositivo y horario de silencio. |
| `/settings/performance` | Cuenta verificada | Automático, modo rápido o más detalle. |
| `/settings/accessibility` | Cuenta verificada | Texto grande, alto contraste y reducir animaciones. |
| `/settings/privacy` | Cuenta verificada | Consentimiento de ubicación, visibilidad del perfil y descarga de datos. |
| `/settings/legal` | Cuenta verificada | Versiones vigentes y estado de aceptación de los documentos. |
| `/settings/about` | Cuenta verificada | Versión, canal, novedades, legal y soporte. |
| `/settings/danger-zone` | Cuenta verificada | Exportar los datos o eliminar la cuenta. |

**Reglas de esta parte:**

- Una persona invitada puede ver el mapa, pero al pulsar **Guardar lugar** se le
  pide **"Crea una cuenta gratis"**.
- Una cuenta sin correo verificado puede ver el mapa, pero no guardar; la app le
  redirige a **Verificar correo**.
- Con la cuenta verificada, **Guardar lugar** abre el formulario de `/places/new`
  con las coordenadas y los datos del POI si venías de un lugar del mapa.
- El onboarding es obligatorio, salvo la ubicación: **Ahora no** siempre está
  disponible. Al terminar se guarda `profiles.onboarded_at`.
- La contraseña necesita **10 caracteres como mínimo, una mayúscula y un
  número**. Se valida con Zod antes de enviarla.
- Si el correo ya tiene cuenta, la app no muestra un error técnico: ofrece
  **Entrar** y **Recuperar contraseña**.
- El botón **Guardar lugar** es una demostración: una cuenta verificada ve
  **"Pronto podrás guardar"**.
- La **protección en dos pasos es opcional**. Se puede usar un código por correo
  o una app de autenticación (TOTP). Al activar la app se generan **8 códigos de
  respaldo** de un solo uso.
- Para desactivar TOTP o cambiar a correo, la app pide un código actual de la
  app. Así se evita que una sesión robada quite la protección.
- **Cerrar todas las sesiones** revoca los refresh tokens; las otras pestañas
  tendrán que entrar de nuevo cuando renueven la sesión.
- El **usuario** es único y privado. Se guarda en minúsculas, con 3 a 24
  caracteres, números o guion bajo. El avatar se recorta a **400 × 400** y se
  guarda como JPEG.
- **Exportar mis datos** genera un ZIP con perfil, ajustes, lugares, marcadores
  personales (con sus imágenes en `marcadores/`), fotos, recorridos y
  aceptaciones legales. La descarga vence a las **24 horas**.
- **Eliminar mi cuenta** pide escribir `ELIMINAR` y una confirmación final.
  Borra la cuenta, sus datos y sus archivos; deja una auditoría con el correo
  hasheado y la fecha de aceptación de ToS si existe.
- Los mensajes de error son amables; los detalles técnicos solo quedan en la
  consola de desarrollo.

**Flujo del correo:**

1. Al registrarse, GoTrue manda el enlace a Mailhog (http://localhost:8025).
2. El enlace abre `http://localhost:8010/verify` (Kong → GoTrue).
3. GoTrue confirma la cuenta y devuelve a `http://localhost:5173/verify#...`.
4. La app detecta la sesión y decide: onboarding si falta, mapa si ya está listo.

La recuperación usa el mismo camino con `redirect_to=/reset-password`. Los
enlaces se configuran con `SITE_URL` y `ADDITIONAL_REDIRECT_URLS` en `.env`.

El **2FA por correo** usa el OTP de 6 dígitos de Supabase. La plantilla
`magic-link.html` muestra el código en vez de un enlace. Al entrar, la app cierra
la sesión temporal de la contraseña y solo la abre cuando el código es correcto.

El **TOTP** usa el MFA nativo de Supabase: Supabase genera el QR, guarda el
secreto y valida el código. Los códigos de respaldo también son nativos. La app
nunca guarda esos secretos en sus propias tablas.

> **Nota de seguridad:** el código por correo es una compuerta del flujo de
> entrada de la app. TOTP sí usa la verificación AAL2 de Supabase. Para esta
> etapa local se eligió esa compuerta simple; endurecer el correo con reglas RLS
> exigiría tocar todas las políticas y quedó fuera de este alcance.

**Exportación y borrado.** Las funciones viven en
`infra/volumes/functions/` y se ejecutan en el contenedor `nortia-functions`
(Edge Runtime). La exportación:
- Reúne los datos con la función `export_user_data` (solo `service_role`).
- Descarga las fotos y el avatar, y crea el ZIP en memoria.
- Limita el archivo a **50 MB** (`EXPORT_MAX_BYTES`) y lo sube a `user-exports`.
- Devuelve una URL firmada válida **24 horas** y registra la fila en
  `data_exports`.

El borrado:
- Verifica la sesión, limpia los archivos de Storage y elimina `auth.users`.
- Guarda en `admin_audit_log` un `email_hash` con HMAC-SHA256 (nunca el correo
  claro), la fecha de aceptación de ToS si existe y la fecha de borrado.
- La clave para hashear vive en `DELETION_HASH_SECRET`; no se expone al
  navegador.

El panel usa la Edge Function `admin-delete-user` para borrar cuentas ajenas:
- Verifica el JWT y el rol real en `profiles`.
- Impide borrarse a sí mismo, borrar a un super-admin y, a un admin normal,
  borrar a otro admin.
- Limpia Storage, registra `user_deleted` en `admin_audit_log` y elimina
  `auth.users`; las claves foráneas borran perfil, lugares, fotos, recorridos,
  tickets y ajustes en cascada.

El baneo usa `admin-ban-user`:
- Solo puede aplicarlo un admin y solo sobre cuentas normales.
- Temporal (24 h, 7 días o 30 días) o permanente, siempre con motivo.
- Actualiza `profiles.banned_at`, `ban_expires_at`, `ban_reason` y `banned_by`,
  y llama a GoTrue con `ban_duration` para bloquear nuevos inicios de sesión.
- Desbanear limpia esos campos y devuelve `ban_duration: 'none'`.
- Cada acción queda en `admin_audit_log` como `user_banned` o `user_unbanned`.

Si actualizas desde la parte 3.2, corre `pnpm run setup` para que se genere
`DELETION_HASH_SECRET` en tu `.env`; el valor no se comparte con el navegador.
La aceptación legal usa `LEGAL_IP_SALT`, que también genera `pnpm run setup`.
La Edge Function `register` crea la cuenta y guarda la aceptación con
`sha256(ip + LEGAL_IP_SALT)`; `accept-legal` hace lo mismo al reaceptar.

---

## 9. Rutas con Valhalla

El motor de rutas es **Valhalla 3.9.3**, autoalojado en Docker y escuchando en
`http://localhost:8002`. En desarrollo local usa un extracto de **Baja
California Sur** (unos 12 MB, de OSM France) que incluye La Paz y el resto del
estado; el clúster de producción sirve un dataset combinado con **Colorado,
Baja California Sur, Ciudad de México, Jalisco y Nuevo León**. No necesita
claves ni servicios de pago.

Además, la app puede calcular rutas sin conexión con **paquetes Valhalla por
región** descargados desde `/route-packs/catalog.json` (ver
`DESPLIEGUE.md`). En web el paquete de teselas se guarda en OPFS y se ejecuta
con `@adret-maps/valhalla-wasm` en un Web Worker; en Android se descarga el
`.tar.zst`, se verifica SHA-256 y se ejecuta con `valhalla-mobile`. Con
conexión se prioriza el Valhalla online para usar siempre los datos más
recientes; el paquete local se usa sin conexión y como respaldo si el servidor
no responde.

**Qué se puede pedir.** El cliente compartido
`packages/shared/src/routing/valhalla.ts` expone:

- `route(points, mode, options)`: ruta ordenada entre dos o más puntos.
- `optimizedRoute(points, mode, options)`: ruta con paradas reordenadas (TSP).
- `isochrone(lat, lng, mode, time, options)`: zona alcanzable en minutos.

En esta fase la app usa **walk, bike, car, truck y ebike** en el planificador.
El mapeo de los seis modos ya existe: `walk → pedestrian`, `bike → bicycle`,
`car → auto`, `truck → truck`, `motorcycle → motorcycle` y `ebike → bicycle` con
`use_hills=0`. La moto queda para una parte posterior.

**Planificador en la app.** El botón **Ruta** del mapa abre un panel con:

- Hasta **5 puntos en total**: origen, destino y 3 paradas intermedias.
- Autocompletado con **Nominatim**; mínimo 3 letras, una petición por segundo y
  caché de resultados.
- Cada campo tiene un botón de **pin** para marcar ese punto directamente en el
  mapa. Mientras eliges, el panel se aparta y un aviso te pide tocar el mapa.
  El punto se llama “Punto en el mapa” y se completa con una búsqueda inversa de
  Nominatim.
- Selector **Caminar / Bici / Auto / Camión / Ebici** con iconos.
- En auto y camión, toggles **Evitar peajes** y **Evitar autopistas**.
- Con 2 puntos usa `route()`. Con 3+ puntos usa `optimizedRoute()` salvo que
  actives **Mantener orden**. El camión siempre respeta el orden manual.
- **Alternativas** solo en auto con 2 puntos; Valhalla no las soporta en rutas
  multipunto.
- **Camión:** envía altura, peso, ancho y largo al costing `truck`. Las medidas
  se guardan en **Ajustes → Vehículo** (`user_settings.vehicle_profile`). El
  modo elegido se recuerda en `localStorage` (`nortia.travelMode`) y los enlaces
  a **Ajustes → Vehículo** llevan `?mode=truck` o `?mode=ebike` para abrir la
  unidad correspondiente.
- **Ebici:** usa `bicycle` con `use_hills=0`. Si la ruta supera la autonomía,
  muestra un aviso y permite iniciar la navegación; no bloquea.
- Se envía `date_time` con la hora local del dispositivo. El extracto actual
  **no tiene dataset de tráfico histórico**, así que el ETA se etiqueta como
  **“Tiempo estimado sin tráfico”**; el código queda listo para un `traffic.tar`
  futuro.
- Resumen de distancia, tiempo y **desnivel** (solo caminar/bici/ebici). No se
  muestra consumo de gasolina ni batería.
- La línea se dibuja en el mapa: verde `#2f9e6f`, azul claro `#38bdf8`, azul
  oscuro `#1d4ed8`, ámbar oscuro `#b45309` o verde azulado `#0f766e`, con borde
  blanco.

> **Ojo con el TSP:** con tres puntos totales Valhalla no tiene nada que
> reordenar, porque el primero y el último quedan fijos. La prueba real usa
> **origen + tres paradas + destino** (cinco puntos) y comprueba que las tres
> paradas cambian de orden.

**Navegación guiada.** El botón **Iniciar navegación** del resumen abre
`/navigate` y guarda la ruta en `sessionStorage`; si no hay ruta válida, vuelve
al mapa.

- Cámara 3D con **pitch 45°** y rumbo dinámico. Si mueves el mapa, la cámara se
  desfija y aparece **Seguir**; el botón **2D/3D** cambia la inclinación.
- Arriba: barra de progreso, cabecera estilo COMAND con reloj y vía actual en
  mayúsculas, y debajo la próxima maniobra con icono grande, distancia e
  instrucción.
- Abajo: brújula con aguja según el rumbo (orienta al norte o vuelve al rumbo),
  escala dinámica en metros/kilómetros, bandera con distancia restante, reloj
  con ETA y duración, silenciar voz y **Terminar**.
- Voz natural local con **Piper** o la voz del navegador, en el idioma de la
  ruta. La antelación de los avisos depende de la velocidad. Se puede silenciar
  y no envía audio a ningún servidor.
- GPS de alta precisión. Si el rumbo varía menos de **10°** durante **3
  muestras**, baja a una lectura cada **3 s**; vuelve a 1 Hz al detectar una
  curva. Se muestra el aviso de consumo alto de batería y un indicador de
  ahorro.
- Cada **10 s** se comprueba la distancia a la polilínea. Si supera **50 m**
  (ajustado por la precisión del GPS), aparece **“Estás fuera de la ruta”** y
  recalcula automáticamente desde la posición actual, conservando las paradas.
  Si falla, muestra **Recalcular** y espera 30 s antes de reintentar solo.
- El camión conserva sus medidas en la sesión de navegación para que el
  recálculo no pierda las restricciones. Se reutiliza la hora local de salida.
- Cada **500 ms** se revisa si toca mostrar la vista de maniobra. Por defecto
  aparece en todas las maniobras a **200 m**; también puede mostrar solo
  glorietas, rampas, incorporaciones, túneles y puentes, o esperar a que la
  persona pulse **Ver vista de cruce**.
- La vista dibuja una glorieta con salida resaltada, carriles recomendados,
  túneles y puentes, o un giro genérico. Los carriles vienen de `turn_lanes` de
  Valhalla y se muestran en cualquier maniobra con dos o más; si no hay datos,
  no se inventan.
- La escena usa una captura del mapa por etapa (más de 260 m, 260–90 m y menos
  de 90 m). La primera se prepara unos 12 s antes de abrir la vista y la
  siguiente en cuanto se muestra la actual, para que el cambio sea inmediato.
- Los túneles y puentes se detectan con una consulta local best-effort a
  `/trace_attributes` sobre la geometría de la ruta. Si falla, la navegación no
  se bloquea y la vista sigue funcionando para las maniobras.
- En **Ajustes → Navegación** se guarda `junction_view_mode`,
  `junction_view_layout`, `junction_view_trigger`, `junction_view_distance_m`
  y `junction_view_duration` en `user_settings`; los invitados usan
  `localStorage`.
- El marcador de posición usa presets en `apps/web/src/assets/markers/`: SVG
  para flecha y peatón; e imágenes PNG recortadas con fondo transparente a
  256 × 256 para vehículos vistos desde arriba. Autos y camionetas:
  `car_top` blanco, `suv_top` plateado, `car_blue_coupe`, `car_red_coupe` y
  `suv_blue`; los horizontales se rotaron para apuntar hacia arriba. Bicicletas:
  `bike_top` naranja, `bike_basket`, `bike_green` y `bike_black`. Motos y
  scooters: `moto_top` azul, `moto_white`, `scooter_yellow` y `scooter_blue`.
  El camión (`truck_top`) usa la vista superior recortada de la hoja de
  referencias: caja blanca y cabina con deflector y tres luces ámbar. El peatón
  (`pedestrian`) es un pin de ubicación vectorizado con persona en negativo,
  base ovalada y degradado aqua.
  En **Ajustes → Navegación → Marcador** se guardan `marker_preset`,
  `marker_custom_path`, `marker_anchor`, `marker_scale` y `marker_rotation` en
  `user_settings`.
- Si hay una imagen personalizada, se pide una URL firmada de **1 hora**,
  cacheada con TanStack Query durante **50 minutos**. El archivo se guarda en el
  bucket privado `markers` (2 MB, PNG/WebP), se comprime a 256 × 256 y se copia
  a IndexedDB para mostrarlo sin red dentro de la app ya abierta.
- La imagen personalizada valida MIME, tamaño, dimensiones 64–1024 px y canal
  alfa. Si no hay transparencia se avisa, pero no se bloquea.
- El marcador rota con el rumbo si el ajuste está activo, con transición CSS de
  **200 ms**; incluye halo de precisión y sombra blanca en modo noche.
- La voz usa `TTSProvider`; en web se implementa con **Piper** en un Web Worker,
  modelos ONNX en OPFS y WASM servidos localmente desde `apps/web/public/piper/`.
  El script `apps/web/scripts/copy-piper-assets.mjs` copia esos WASM desde
  `node_modules` en `predev` y `prebuild`; no se versionan. Si el modelo no está
  descargado, se usa la voz del navegador.
- Las voces `es_MX`, `es_ES` y `en_US` se descargan bajo pedido desde
  **Ajustes → Voz**. Cada modelo pesa unos **60 MB**; se muestra el tamaño y el
  progreso. Los ajustes `voice_locale`, `voice_volume` y `voice_rate` viven en
  `user_settings`.
- `useNavigationVoice` compone prefijos traducidos y avisa **60 s** (entre 1 y
  2 km), **20 s** (entre 60 y 600 m) y **4 s** (entre 15 y 120 m) antes. A pie no
  se da el primero. Sin velocidad fiable usa 1 km, 300 m y 30 m. La voz elegida
  se usa según el idioma de la ruta; en inglés se selecciona `en-US`.
- El límite de velocidad sale de `trace_attributes` de Valhalla
  (`edge.speed_limit`, datos de OpenStreetMap). Cubre bien las carreteras y poco
  las calles urbanas. Sin conexión solo se muestra la velocidad.
- Los mapas offline usan **Cache API** y un protocolo `nortia://` registrado con
  `addProtocol`. El estilo offline sustituye las fuentes por vector, satélite,
  DEM y glifos; MapLibre lee las teselas de la caché del dispositivo.
- `offline_regions` guarda las zonas públicas y las privadas dibujadas por cada
  persona (`owner_id`). `offline_downloads` guarda estado, progreso y bytes; la
  UI usa el índice local de `localStorage` como fuente de verdad del dispositivo.
- La descarga incluye vector z6–14, satélite z6–13, relieve z6–14 y glifos. Se
  muestra el tamaño estimado y se bloquea si supera **500 MB** o la cuota del
  perfil (200/500/1000 MB). Un fallo limpia la caché parcial.
- El **service worker de la PWA** precarga con Workbox el shell de la app para
  recargar sin internet. No cachea Supabase, Valhalla, Overpass ni `/piper/`; el
  mapa offline sigue usando su propia Cache API. La app abre con los datos
  locales aunque las consultas de perfil tarden o fallen.
- Sin conexión, el mapa cambia al estilo offline y muestra el banner
  **“Modo offline activo”**; al volver la red, recupera el estilo normal.
- Los borradores de lugar guardan solo ids de fotos; los blobs viven en una cola
  **`idb-keyval`** (`nortia-offline-photos`). Los borradores antiguos se migran
  automáticamente. Una foto con **Solo local** nunca se sube.
- La sincronización procesa lugares, fotos y tracks en ese orden. El indicador
  de la barra superior suma los pendientes y abre un panel con **Sincronizar
  ahora**. Si se borra la app con fotos pendientes, se pierden y el panel lo
  avisa antes.
- TanStack Query se persiste en IndexedDB con un `Persister` de `idb-keyval`.
  Solo se guardan consultas seguras (lugares, categorías, vehículo, voz,
  marcador y tracks). Sin red, `staleTime` es infinito; al volver la conexión,
  las consultas importantes se refrescan.
- Las fotos ya vistas se cachean como blobs en IndexedDB para que el detalle no
  muestre imágenes rotas sin red.
- Los tracks se guardan en `idb-keyval` si no hay red o falla la subida. La
  tabla `public.tracks` guarda el LineString, distancia, ascenso, duración y
  perfil de elevación; la sincronización los sube en orden después de lugares y
  fotos.
- Al llegar se muestra **“Has llegado”**.
- Funciona para invitados y no guarda nada en la base de datos.

**Nominatim.** La búsqueda usa el servicio público de OpenStreetMap por defecto.
Respeta el límite de **1 petición por segundo** y guarda resultados en caché. Si
más adelante quieres una instancia propia, define `VITE_NOMINATIM_URL` en
`.env`. Nominatim aparece también en los créditos.

**Elevación.** Para calcular el desnivel y para que `use_hills` funcione,
Valhalla descarga datos SRTM de Baja Sur (**~640 MB**) y los usa al construir
los tiles. Si no hay datos de elevación, el desnivel se oculta y las rutas de
bici no pueden evitar cuestas.

**Memoria y disco.** El contenedor tiene un tope de **3 GB**, pero con este
extracto usa unos **90 MB en reposo**. Los tiles ocupan unos **19 MB**, el PBF
unos **12 MB**, las bases de admin/timezones unos **125 MB** y la elevación
unos **640 MB**. La primera construcción con elevación tarda unos minutos más;
después el arranque es inmediato. Valhalla es un compose aparte del de Supabase:
el tope de **3.25 GB** sigue siendo solo para Supabase y este motor no lo
consume.

**Comandos:**

```bash
pnpm valhalla:up      # descarga, construye y arranca (la primera vez tarda)
pnpm valhalla:status  # versión y fecha de los tiles
pnpm valhalla:logs    # build y peticiones en vivo
pnpm valhalla:rebuild # borra los tiles y los reconstruye desde el PBF
pnpm valhalla:reset -- --yes # borra extracto, tiles y configuración
pnpm valhalla:down    # apaga el contenedor
```

**Cambiar de región.** El extracto se configura en
`infra/valhalla/docker-compose.yml` con `tile_urls`. Para usar otra zona:

1. Cambia la URL por otro `.osm.pbf` (por ejemplo, otra entidad de México en
   https://download.openstreetmap.fr/extracts/).
2. Ejecuta `pnpm valhalla:reset -- --yes` y luego `pnpm valhalla:up`.

También puedes dejar un archivo `.osm.pbf` dentro de
`infra/valhalla/custom_files/` y quitar `tile_urls`; el contenedor lo usará sin
descargar nada. **Fuera del extracto no hay ruta**: Valhalla devuelve un error
de puntos desconectados que el cliente traduce como `noRoute`.

**CORS y proxy.** Valhalla no envía cabeceras CORS. Para el navegador, Vite
hace de puente con la ruta `/valhalla` (ver `apps/web/vite.config.ts`). Si algún
día sirves la PWA con otro servidor, tendrás que repetir ese proxy. Las pruebas
de Node usan `http://localhost:8002` directamente.

`valhalla.json` vive en `infra/valhalla/valhalla.json` y fija las rutas de los
tiles, la elevación, el puerto y los límites de servicio. El extracto, los
tiles, la elevación y las bases auxiliares viven en
`infra/valhalla/custom_files/` y **no se versionan**.

---

## 10. Idiomas y diseño

**Mapas.** El mapa usa MapLibre y tres estilos propios:

- `apps/web/src/features/map/styles/mercedes2013.json`: fondo `#e8e6df`, agua
  `#9fc4d4` con costa `#7fa9bc`, edificios `#d8d3c7` con contorno `#b8b2a5`,
  vías principales `#f2c200` con borde `#b88900`, secundarias en arena tenue
  `#d9c393` con borde `#a99462`, terciarias grises `#cfcfcd` con borde
  `#a3a3a1`, menores grises `#c7c7c7`/`#dcdcdc`, etiquetas de vía por jerarquía
  y cielo/luz para el 3D.
- `dark.json`: fondo `#051425`, agua `#07243a`, edificios `#16222e` con
  contorno `#2c3a4c`, vía principal amarilla `#f2c200`, secundaria arena
  tenue `#9c8c68`, terciaria `#4b5c6d`, menores `#3b4a59`/`#2f3d4b` y
  etiquetas claras con halo `#051425`.
- `satellite.json`: imagen de Sentinel-2 con cielo, etiquetas más grandes y la
  capa de ruta encima.

La capa base de ruta es ámbar en los tres estilos, con halo `#f2c200` y borde
blanco de 10 px. El planificador la recolorea en tiempo de ejecución según el
modo: verde para caminar, azul claro para bici y azul oscuro para auto; el halo
cambia con ella.

Los tiles vienen de **OpenFreeMap** (calles, etiquetas y glifos Noto Sans), el
satélite de **EOX Sentinel-2 cloudless** y el relieve de **AWS Terrain Tiles**.
Son servicios públicos gratuitos sin clave, pero requieren internet. La licencia
del satélite EOX es para uso no comercial; si el proyecto pasa a comercial, hay
que cambiar de proveedor o usar tiles locales.

El botón **i** abre la lista completa de créditos. El crédito de OpenStreetMap
sigue siempre visible; en satélite también se muestra el crédito de EOX. La
rotación está activa y la brújula vuelve al norte. **3D** inclina el mapa y
activa el relieve; el estilo, el tamaño de los marcadores y el relieve se
guardan en `user_settings` (`map_marker_size` para los lugares guardados y los
POI), y los invitados los recuerdan solo en su navegador.

**Lugares.** `fetchPOIs()` construye una consulta Overpass con
`poi_categories.osm_tags` y pide las categorías activas de un área ampliada un
50 % alrededor del viewport. Los resultados se guardan en una **caché espacial
en IndexedDB** durante 24 horas y se muestran al instante si la zona ya está
cacheada; después se actualizan en segundo plano. La app precarga una zona
vecina cuando el mapa queda quieto. Los marcadores se agrupan con radio 50 hasta
el zoom 15 y se muestran como máximo **150** en perfil alto y **50** en
medio/bajo. El panel de filtros usa `user_settings.active_layers` para las
cuentas y `nortia.map.preferences` para invitados. La ficha del lugar muestra
nombre, categoría, dirección y el botón **Guardar lugar**; los invitados ven el
aviso para crear cuenta y las cuentas verificadas pasan al formulario de lugar.

**Lugares guardados y fotos.** La ruta `/places` lista los lugares de la cuenta
con sus favoritos, etiquetas y fotos. El formulario usa un mini-mapa para elegir
el punto y comprime cada foto a JPEG de máximo 1600 px y menos de 500 KB antes
de subirla a `place-photos` con la ruta `{user_id}/{place_id}/{uuid}.jpg`. La
tabla `photos` guarda el estado `pending` y la visibilidad privada hasta que un
administrador la apruebe. Las fotos se pueden quitar con borrado suave
(`deleted_at`) y reportar en `photo_reports` con `source='user'`. El archivo de
una foto quitada se conserva para revisión; al borrar el lugar completo se
limpian todos sus archivos de Storage.

**Moderación por reportes.** El dueño ve sus fotos con el estado **En revisión**,
**Aprobada**, **Rechazada**, **Reportada** u **Oculta**. Cualquier persona que
pueda ver una foto pública puede reportarla con los motivos **Desnudos**,
**Violencia**, **Spam** u **Otro**. Al llegar a **3 reportes sin resolver** de
personas distintas, un trigger marca la foto como `flagged` y deja de ser
pública. La administración resolverá los reportes en la parte 15.2; mientras
tanto, `resolved_at` queda nulo. Al rechazar una foto se crea un aviso en
`notifications` para el dueño, respetando `notifications_enabled`.

**Centro de notificaciones.** La campana del mapa muestra el número de avisos
sin leer y se actualiza con **Realtime** en cuanto entra uno nuevo. El panel
agrupa por **Hoy**, **Ayer**, **Esta semana** y **Anteriores**, y filtra por
**Sistema**, **Tráfico**, **Actualizaciones**, **Social** y **Promociones**.
Cada aviso se puede marcar como leído; también hay un botón para marcar todas
como leídas. Los avisos se guardan **30 días** y después se borran solos con una
tarea diaria de `pg_cron`. Las categorías desactivadas se ocultan de la bandeja
y del contador, pero no se borran. En `/settings/notifications` se eligen las
categorías, se activa el push del navegador y se configura un horario de
silencio con la zona horaria del dispositivo. Todas las categorías pueden
enviarse por push si la persona las tiene activas. El envío usa VAPID, respeta
`notification_push_allowed` y borra las suscripciones caducadas. La base solo
avisa a `send-push` mediante `pg_net` cuando el aviso puede salir; además del
`notification_id`, la función acepta un payload directo con `title`, `body`,
`action_url` y `category`. La llave de servicio se guarda en Vault, no en la
migración.

**Avisos y novedades.** La tabla `notices` guarda los avisos con severidad
**info**, **warning** o **critical** y una ventana de fechas. El banner aparece
en la parte superior del mapa y de Ajustes, consulta cada 15 s y muestra el aviso
activo de mayor severidad que la persona no haya descartado; **Ver más** abre
`/announcements#id` y **Descartar** se guarda en `announcement_reads`. Los
invitados pueden descartar en su navegador. `/announcements` muestra el historial
completo para las cuentas y solo los activos para invitados. `/whats-new` lee
`app_versions` estables, renderiza el Markdown bilingüe de `changelog_md` y
`changelog_md_en`, y guarda en `user_version_seen` la versión abierta o, si no
hay una concreta, la más reciente. Al
publicar una versión estable, un trigger actualiza `current_version` y crea una
notificación de categoría **updates** para las cuentas que no hayan apagado los
avisos. `useVersionCheck()` compara la versión instalada con
`min_supported_version`; si es menor, muestra un modal bloqueante **Actualiza
Nortia** que no se puede cerrar.

**Legal.** `/legal/:type` muestra Términos, Privacidad, Cookies y Aviso legal en
Markdown, con selector de versiones e historial. El registro exige aceptar los
términos y la privacidad; la Edge Function `register` crea la cuenta y guarda la
aceptación con `sha256(ip + LEGAL_IP_SALT)`. Si se publica una versión con
`requires_reacceptance=true`, `useLegalCheck()` muestra un modal bloqueante; la
Edge Function `accept-legal` añade una fila nueva y conserva las anteriores. El
ZIP de exportación ya incluye las aceptaciones. Las imágenes subidas son
responsabilidad de quien las sube. Los textos iniciales son plantillas
bilingües revisables antes de un lanzamiento comercial.

**Guardado sin internet.** Si no hay conexión, el lugar y las fotos comprimidas
se guardan en **IndexedDB**. Aparecen en `/places` como **Pendiente de subir** y
se sincronizan al volver la conexión o al reabrir la app mientras esté
disponible. Editar o borrar un lugar ya sincronizado requiere conexión en esta
fase. En simple: es una mochila local del navegador que se vacía sola cuando
vuelve internet.

**Marcadores personales.** En `/places/markers` (también en **Mis
marcadores** de `/places` y de la navegación de Ajustes) cada cuenta crea hasta
50 marcadores propios con nombre, icono integrado y, opcionalmente, una imagen
PNG o WebP de 64–1024 px y máximo 2 MB. La imagen se prepara como PNG 256×256
centrado sobre fondo transparente, sustituye al icono y se guarda en el bucket
privado `markers` con la ruta
`{user_id}/place-markers/{category_id}-{uuid}.png`. Se cachea en IndexedDB para
seguir viéndose sin conexión. Los marcadores viven en `poi_categories` con
`user_id` y slug `personal-*`; al guardar o editar un lugar se eligen en un
selector agrupado entre **Categorías generales** y **Mis marcadores**, donde
también se pueden crear sin salir del formulario. Al eliminar un marcador se
avisa cuántos lugares lo usan y esos lugares quedan sin marcador
(`ON DELETE SET NULL`) y vuelven al icono genérico. La exportación incluye
`place_markers` y sus imágenes en `marcadores/`.

**Marcadores guardados.** El mapa muestra los lugares guardados: dorado con
estrella para favoritos, navy con marcador para el resto y un marcador punteado
para los que aún no se han subido. Si el lugar tiene categoría o marcador
personal, usa su icono o su imagen recortada en círculo; si no, cae al icono
genérico. Se conservan los estilos de favorito y pendiente y los colores del
perfil activo. Su tamaño sigue el ajuste **Tamaño de marcadores** de **Ajustes →
Mapa** (0.5×–2.0×), igual que los POI, su anillo de selección y los grupos; se
dibujan desde imágenes al doble de resolución para que no pixelen. Al
crearlos, editarlos o borrarlos, la consulta de TanStack Query se invalida y el
mapa se actualiza sin recargar.

**Overpass sin clave.** La app prueba primero la instancia principal de FOSSGIS
y luego **private.coffee**. Si quieres usar otro servidor, define
`VITE_OVERPASS_URL` en `.env` con la URL del intérprete. Si todos están
ocupados, el mapa sigue funcionando y el panel muestra un mensaje amable con
**Reintentar**.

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

- Sistema: https://stitch.withgoogle.com/projects/12199248311642043325
- Pantallas de esta parte: https://stitch.withgoogle.com/projects/816058515176461134
  (proyecto **Nortia · Pantallas**, sistema `assets/a304e3be7aed44a4bde12ae51f5b3c34`)
- Documento local: [`design/DESIGN.md`](design/DESIGN.md)
- Tokens: `packages/shared/src/styles/tokens.css`
- Clases: `bg-map-primary`, `bg-map-surface`, `text-map-text`,
  `text-mercedes-accent`, `border-map-border`, `ring-focus`, etc.

Las pantallas generadas en Stitch son: registro, verificación de correo,
inicio de sesión, recuperación, nueva contraseña, bienvenida, idioma, ubicación,
rendimiento, cierre del onboarding, aviso para invitados, ajustes de seguridad,
verificación en dos pasos, activación de la app de autenticación, activación por
correo, códigos de respaldo, dispositivos conectados, perfil, zona de peligro,
exportación lista, confirmación de eliminación, mapa principal, créditos,
ajustes de mapa, mapa con lugares y filtros, ficha de lugar seleccionado,
mis lugares, nuevo/editar lugar, detalle con galería, mapa con lugares guardados,
detalle con moderación de fotos, planificador de ruta de escritorio,
planificador de ruta móvil, navegación turn-by-turn de escritorio,
navegación turn-by-turn móvil, ajustes de vehículo de escritorio, ajustes de
vehículo móvil, ajustes de navegación de escritorio, ajustes de navegación móvil,
vista de cruce dividida de escritorio, vista de cruce dividida móvil, vista de
cruce a pantalla completa de escritorio, vista de cruce a pantalla completa
móvil, ajustes de marcador de escritorio, ajustes de marcador móvil,
navegación con marcador personalizado de escritorio, navegación con marcador
personalizado móvil, ajustes de voz de escritorio, ajustes de voz móvil,
navegación con voz natural de escritorio, navegación con voz natural móvil,
ajustes de mapas sin conexión de escritorio, ajustes de mapas sin conexión
móvil, dibujar zona de escritorio, dibujar zona móvil, mapa en modo offline de
escritorio, mapa en modo offline móvil, pendientes de sincronizar de escritorio,
pendientes de sincronizar móvil, detalle con fotos pendientes de escritorio,
detalle con fotos pendientes móvil, recorridos de escritorio, recorridos
móviles, centro de notificaciones de escritorio, centro de notificaciones móvil,
ajustes de notificaciones de escritorio, ajustes de notificaciones móvil,
permiso push denegado de escritorio, permiso push denegado móvil, banner de
aviso en el mapa de escritorio, banner de aviso en el mapa móvil, historial de
avisos de escritorio, historial de avisos móvil, novedades de escritorio,
novedades móvil, actualización obligatoria de escritorio, actualización
obligatoria móvil, crear cuenta con aceptación legal de escritorio, crear
cuenta con aceptación legal móvil, legal de escritorio, legal móvil, revisión
de documentos legales de escritorio y revisión de documentos legales móvil,
shell de Ajustes de escritorio, shell de Ajustes móvil con menú abierto,
rendimiento de escritorio, rendimiento móvil, accesibilidad de escritorio,
accesibilidad móvil, almacenamiento de escritorio, almacenamiento móvil,
privacidad de escritorio, privacidad móvil, acerca de escritorio, acerca de
móvil, vista de maniobra con preview de escritorio, vista de maniobra con
preview móvil, ajustes del marcador de escritorio, ajustes del marcador móvil,
grabar recorrido de escritorio, grabar recorrido móvil, detalle de recorrido de
escritorio, detalle de recorrido móvil, importar GPX de escritorio y importar
GPX móvil.

La clave de Stitch **no se usa dentro de la app**. Vive en la configuración del
servidor MCP de tu editor. En `.env` guardamos una copia de referencia:

```env
STITCH_API_KEY=tu-clave-aqui
```

En este equipo la clave del `.env` y la del MCP ya están sincronizadas. Si
cambias de equipo, pega la clave en ambos sitios: `.env` y configuración MCP.

El flujo para una pantalla nueva está en [`design/README.md`](design/README.md).

---

## 11. Si algo no funciona

**Docker no responde**

```bash
sudo systemctl start docker
```

**El puerto 8010 está ocupado**

Cambia `KONG_HTTP_PORT=8011` en `.env`, corre `pnpm run setup` y luego
`pnpm supabase:up`.

**Valhalla no responde, tarda o se reinicia**

La primera vez descarga el extracto y construye los tiles; puede tardar varios
minutos. Mira el progreso:

```bash
pnpm valhalla:logs
```

Cuando termine, comprueba:

```bash
pnpm valhalla:status
```

Si el build falló a medias, reconstruye con `pnpm valhalla:rebuild`. Si el
problema es el extracto o la configuración, `pnpm valhalla:reset -- --yes` y
vuelve a empezar.

**El puerto 8002 está ocupado**

Cambia el puerto en `infra/valhalla/docker-compose.yml` y el `target` del proxy
`/valhalla` en `apps/web/vite.config.ts`. Reinicia Vite después de cambiar el
proxy.

**Valhalla dice que no hay ruta**

En producción Valhalla cubre **Colorado, Baja California Sur, Ciudad de México,
Jalisco y Nuevo León**; en desarrollo local el extracto por defecto es **Baja
California Sur**. Si el origen o el destino están fuera del extracto, el
servidor no puede conectarlos. El planificador muestra un aviso amable. Sin
conexión, instala el paquete de la región en **Ajustes → Rutas sin conexión**;
si falta, la app muestra un aviso específico para descargarlo. En desarrollo
puedes cambiar el extracto y reconstruir los tiles; el resto de la app no
cambia.

**No aparecen resultados al buscar un lugar**

Nominatim público permite **una búsqueda por segundo**. Escribe al menos 3
letras y espera un momento. Si el problema sigue, revisa la conexión o define
`VITE_NOMINATIM_URL` con una instancia propia.

**La ruta no muestra desnivel**

El desnivel solo se calcula si Valhalla tiene datos de elevación. Comprueba que
`build_elevation` siga en `True` y reconstruye con `pnpm valhalla:rebuild`.

**La navegación no pide la ubicación**

El navegador solo permite geolocalización en `localhost` o HTTPS. Revisa los
permisos del sitio y pulsa **Reintentar** en la tarjeta de aviso. En un equipo
sin GPS, la navegación no puede seguir la posición.

**La cámara no sigue o no se oye la voz**

Si moviste el mapa, pulsa **Seguir**. Si la voz está silenciada, usa el botón del
altavoz en la barra inferior. Si el navegador no tiene voces instaladas, el
botón aparece desactivado y la navegación sigue funcionando sin audio.

**El GPS tarda en actualizar**

Si el rumbo cambia poco, la navegación baja a una lectura cada 3 s para ahorrar
batería. Es normal: al llegar a una curva vuelve a 1 Hz. El aviso de consumo
alto de batería recuerda que la navegación activa usa el GPS de forma intensiva.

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

**No llega el correo de registro**

1. Abre http://localhost:8025 y comprueba que `nortia-mailhog` esté encendido:

   ```bash
   docker compose --env-file .env -f infra/docker-compose.yml ps mailhog
   ```

2. Revisa los registros de Auth:

   ```bash
   pnpm supabase:logs
   ```

3. Si el enlace del correo abre **Unauthorized**, reinicia Kong; la ruta
   `/verify` vive en `infra/volumes/api/kong.template.yml`:

   ```bash
   docker compose --env-file .env -f infra/docker-compose.yml restart kong
   ```

4. Confirma que `.env` tenga `ENABLE_EMAIL_AUTOCONFIRM=false`,
   `SMTP_HOST=mailhog`, `SMTP_PORT=1025` y `SMTP_USER`/`SMTP_PASS` vacíos.
   Mailhog local no usa TLS, así que GoTrue debe conectar sin autenticación.

**No llega el código de 6 dígitos del 2FA**

Comprueba que `nortia-mail-templates` esté encendido y que Auth pueda leer la
plantilla:

```bash
docker compose --env-file .env -f infra/docker-compose.yml ps mail-templates
docker exec nortia-auth wget -qO- http://mail-templates/magic-link.html
```

Si el segundo comando falla, revisa `infra/volumes/templates/magic-link.html`.
Si cambiaste la plantilla, recrea Auth:

```bash
docker compose --env-file .env -f infra/docker-compose.yml up -d --force-recreate auth
```

**No puedo desactivar la app de autenticación**

Es intencional: la app pide el código actual antes de quitar TOTP. Si los
códigos de respaldo existen, la app los borra y vuelve a verificar el código
para que Supabase permita quitar el factor. Si el código cambió mientras tanto,
escribe el nuevo y vuelve a intentar.

**Cerré todas las sesiones y otra pestaña sigue mostrando la cuenta**

El refresh token ya no sirve, pero el access token puede seguir vivo hasta que
vence. La otra pestaña pedirá entrar de nuevo cuando intente renovar la sesión.

**La consola dice `supabaseKey is required`**

Faltan `VITE_SUPABASE_URL` o `VITE_SUPABASE_ANON_KEY` en `.env`. Corre
`pnpm run setup` y reinicia `pnpm dev`. Vite lee el `.env` de la raíz del
proyecto gracias a `envDir` en `apps/web/vite.config.ts`.

**El mapa se ve vacío o sin calles**

Las calles y el satélite se piden por internet a OpenFreeMap y EOX. Comprueba la
conexión y mira la consola del navegador. Si estás sin conexión, descarga antes
una zona en **Ajustes → Sin conexión**; el mapa cambiará solo al modo offline y
mostrará el banner **“Modo offline activo”**. Si la zona descargada no cubre el
lugar que estás viendo, las teselas que faltan quedan en blanco. El relieve viene
de AWS Terrain Tiles; si falla, el resto del mapa sigue funcionando.

**No veo los lugares o el panel dice que no pudo cargarlos**

Overpass es un servicio público y a veces está ocupado. La app reintenta con
otra instancia y te deja pulsar **Reintentar**. Comprueba que
`overpass-api.de` o `overpass.private.coffee` respondan desde el
navegador. Si tu red bloquea uno, define `VITE_OVERPASS_URL` con otro intérprete
público. Sin internet, el mapa y los estilos siguen funcionando, pero no se
descargan lugares nuevos.

**No puedo subir una foto**

Usa JPG, PNG o WebP. La app la reduce a 1600 px y menos de 500 KB. Si la foto
original es enorme o el formato no se puede leer, prueba con otra imagen.
Revisa también que haya conexión; sin internet el lugar puede guardarse, pero
las fotos quedan pendientes.

**Un lugar aparece como “Pendiente de subir”**

Se guardó en IndexedDB porque no había conexión. Vuelve internet y pulsa
**Reintentar**, o espera a que la app lo suba sola. Si ya no quieres ese lugar,
pulsa **Quitar**; se borra solo de este dispositivo.

**No veo “Mis lugares”**

El enlace aparece en el mapa. Necesitas una cuenta con el correo verificado; si
no, la app te lleva a **Verificar correo** o a entrar. Los lugares son privados:
cada cuenta ve solo los suyos.

**No veo las etiquetas o el satélite**

Revisa que `tiles.openfreemap.org` y `tiles.maps.eox.at` respondan desde el
navegador. En redes muy restrictivas puede hacer falta cambiar de proveedor o
usar los tiles locales de Tilemaker.

**El reset borró mi rol de admin**

Las cuentas se conservan, pero los roles viven en las tablas de Nortia. Vuelve a
ejecutar:

```bash
pnpm db:admin tu@correo.com
```

Si no queda ningún super-admin, esa cuenta recupera ese rol; si ya hay uno, se
queda como admin normal.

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

**No puedo exportar o eliminar mi cuenta**

Comprueba que `nortia-functions` esté encendido:

```bash
docker compose --env-file .env -f infra/docker-compose.yml ps functions
docker compose --env-file .env -f infra/docker-compose.yml logs --tail=100 functions
```

Si cambiaste el código de una función, reinicia el contenedor; Edge Runtime
cachea los trabajadores:

```bash
docker compose --env-file .env -f infra/docker-compose.yml restart functions
```

También revisa que `.env` tenga `DELETION_HASH_SECRET` y que
`SUPABASE_PUBLIC_URL` sea `http://localhost:8010`.

**La descarga de la exportación da 403 o conexión rechazada**

La URL firmada debe apuntar a `http://localhost:8010`, no a la dirección interna
`kong:8000`. Revisa `SUPABASE_PUBLIC_URL` y reinicia `functions` y `kong`.

**No llegan las notificaciones push**

1. Comprueba que `.env` tenga `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y
   `VITE_VAPID_PUBLIC_KEY`. Si faltan, corre `pnpm run setup` y reinicia
   `functions` y `pnpm dev`.
2. Entra a `/settings/notifications` y revisa el estado de **Este dispositivo**.
   Si el navegador bloqueó los avisos, permítelos desde los ajustes del sitio.
3. La base necesita `pg_net`, `pg_cron`, la tabla `notifications` en Realtime y
   el secreto de servicio en Vault. `pnpm db:migrate` los configura; si acabas
   de actualizar, ejecuta `pnpm db:migrate` y reinicia `functions` y `realtime`.
4. La función `send-push` se puede probar con la llave de servicio; si responde
   `blocked`, revisa el horario de silencio, la categoría o el interruptor
   general. El trigger no llama a la función si `notification_push_allowed`
   devuelve algo distinto de `allowed`.
5. La prueba E2E de entrega usa `PUSH_SINK_URL` (por defecto
   `https://httpbin.org/status/201`). Si tu red no permite ese endpoint, define
   otro que responda 2xx.

**La app se queda en "Actualiza Nortia"**

Revisa `global_settings.min_supported_version` y la versión de
`apps/web/package.json`. En desarrollo, si elevaste la mínima para probar el
modal, vuelve a bajarla o sube la versión de la app antes de recargar.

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

## 12. Pruebas y calidad

- **Vitest** prueba la configuración de la ciudad, del mapa y de los idiomas,
  además de construir consultas Overpass, normalizar lugares, el clustering,
  los perfiles de rendimiento, la protección de páginas privadas y el cliente
  de Valhalla (mapeos, peticiones, errores, `use_hills`, desnivel, polilínea y
  timeouts). También prueba el cliente de Nominatim (búsqueda e inversa), los
  colores de las vías, el formato de distancia/tiempo, la geometría de
  navegación, la próxima maniobra, el ETA, los avisos de voz según la velocidad,
  el cambio de GPS en rectas y la sesión de navegación. También prueba el perfil de vehículo, el
  costing del camión, el aviso de autonomía del ebici, `date_time` con la hora
  local del dispositivo y la comprobación de desvío cada 10 s. Para las rutas
  sin conexión prueba el catálogo de paquetes, la cobertura por bbox, el índice
  local, el SHA-256 incremental y el enrutado local con fallback al servidor. Para la vista de maniobra
  prueba la activación por tipo, la prioridad de túneles y puentes, la distancia
  de 200/1000 m, el diseño automático, los carriles, la duración y los túneles
  activos. Para el marcador prueba la limpieza de ajustes, los límites de
  escala, los tipos PNG/WebP, la caché de localStorage y el Blob en IndexedDB.
  Para los marcadores personales prueba la ruta privada de la imagen y los
  iconos de lugares guardados con categoría, variantes y colores del perfil.
  Para la voz prueba los límites de volumen/velocidad, la selección de voz por
  idioma, los prefijos con distancia y las etapas de anuncio. Para los
  mapas sin conexión prueba la conversión bbox→teselas, la estimación de tamaño,
  las cuotas 200/500/1000 MB, la cobertura, las claves de caché y los estilos
  `nortia://`. Para los datos sin conexión prueba la cola de fotos con
  `idb-keyval`, los borradores migrados, las fotos solo locales, la cola de
  tracks, la agregación del indicador y el filtro de persistencia de consultas.
  Para tracks prueba la geometría Turf, el ascenso con histéresis, los niveles
  de pendiente, el perfil de elevación, la normalización del trazado y el
  round-trip GPX con metadata, elevación y tiempos.
  Para los estilos prueba la jerarquía amarilla, las capas de etiquetas, el
  cielo/luz, los edificios y el halo de ruta. Para las preferencias del mapa
  prueba la normalización del tamaño de marcadores entre 0.5× y 2.0×. Para notificaciones prueba la
  agrupación por fecha, el contador sin leer, el filtrado por categorías
  desactivadas, la caducidad, el horario de silencio diurno y nocturno y la
  conversión de la clave VAPID base64url. Para avisos prueba la severidad, el
  descarte y las ventanas de fechas; para versiones prueba la comparación
  numérica, las betas y el umbral de actualización; para legal prueba la
  selección de la versión vigente y los documentos pendientes de aceptar. Son
  **260 pruebas**. Las **5 pruebas en vivo** de Valhalla se saltan si no está
  encendido; se ejecutan con `pnpm routing:test`.
- **Playwright** abre la app y el panel en un navegador de verdad y comprueba la
  primera elección de idioma, el cambio español/inglés sin recargar, el mapa y
  el crédito de OpenStreetMap, sin errores en la consola. También recorre el
  registro completo: crea la cuenta, lee el enlace en Mailhog, verifica, pasa el
  onboarding, llega al mapa, prueba el aviso de invitado, el correo repetido y
  la recuperación. También activa 2FA por correo, activa TOTP, entra con un
  código de app y con un código de respaldo, cambia de método, lo desactiva y
  comprueba que cerrar todas las sesiones invalida el refresh token. También
  edita el perfil, comprueba que el usuario único rechaza duplicados, sube un
  avatar y verifica que mida 400 × 400. Por último exporta un ZIP con lugares,
  foto, track y aceptación legal, y elimina una cuenta comprobando la cascada,
  el borrado de Storage y la auditoría con el correo hasheado. Al terminar borra
  las cuentas y los correos de prueba. También comprueba el mapa a pantalla
  completa, los tres estilos, el 3D, la brújula, el click, el botón **i** y que
  Ajustes guarde estilo, tamaño de marcadores, relieve y 3D en la cuenta. Para los lugares simula
  Overpass: comprueba la carga, los filtros, el popup, la ficha, el aviso de
  guardar, la persistencia en la cuenta, la apertura de grupos al acercarse y el
  límite de 50/60 según el perfil. Para los lugares guardados crea uno con dos
  fotos, comprueba la base y Storage, edita, cambia favorito, quita una foto con
  borrado suave, reporta la otra y borra el lugar verificando la limpieza. También
  prueba el guardado sin internet, la sincronización al volver y la protección
  para invitados. También comprueba los estados de moderación del dueño y los
  motivos nuevos de reporte. Para los marcadores personales crea uno con imagen,
  lo usa en un lugar, verifica su icono personalizado en el mapa, lo edita y lo
  elimina con el aviso de lugares afectados; también valida la imagen y la
  creación desde el formulario. Para el planificador simula Nominatim y Valhalla y
  comprueba que la ruta a pie se dibuja en verde, que se puede marcar el origen
  en el mapa, que añadir una parada recalcula, que **Evitar peajes** cambia la
  petición y que las pestañas de alternativas cambian el resumen. Para la
  navegación simula la geolocalización y comprueba la cámara, el rumbo, el
  2D/3D, los avisos de voz, el aviso de batería, el recálculo automático a los 10 s,
  el cambio de frecuencia del GPS y la vuelta al mapa. Para la vista de maniobra
  comprueba el split automático en móvil, la pantalla completa con la franja de
  instrucción, el peek de 3 s, el modo desactivado, la antelación de 200 m y el
  botón manual. También guarda y recupera los ajustes de navegación. Para el
  marcador comprueba la rotación con el rumbo, el cambio de preset al instante,
  que un PNG transparente conserva el alfa y que el Blob cacheado se usa al
  cortar la red. Para la voz comprueba el panel con el respaldo del navegador,
  que el cambio es-MX/es-ES cambia el idioma, el volumen y la velocidad, y que
  la navegación compone “En 300 metros” y “Ahora”. Para mapas sin conexión
  descarga el Centro de La Paz, comprueba que la fila queda `ready`, corta la
  red, verifica el banner y las teselas desde Cache API, cambia a satélite,
  recarga sin internet y confirma que el mapa sigue visible. También comprueba
  que el perfil rápido bloquea Baja California Sur, que eliminar libera la caché
  y que una zona dibujada se guarda como privada. Para datos sin conexión
  comprueba que una foto añadida sin red se encola, que el indicador muestra el
  pendiente, que se sube al reconectar, que una foto **Solo local** no se sube,
  que recargar sin internet mantiene los lugares persistidos y que un recorrido
  grabado sin red se sincroniza después. También importa y exporta GPX, revisa
  archivos inválidos y comprueba que el mismo GPX conserva puntos y
  estadísticas. Para notificaciones inserta avisos con
  la llave de servicio y comprueba que el badge sube sin recargar, que se puede
  filtrar por categoría, que marcar todas actualiza `read_at`, que desactivar
  una categoría la oculta de la bandeja y del contador, y que el push se
  bloquea con silencio, categoría desactivada o push apagado. También simula la
  suscripción del navegador y comprueba la fila en `push_subscriptions`; con una
  suscripción de prueba y un endpoint 2xx verifica que el trigger actualiza
  `last_used_at`, que el silencio y la categoría apagada no lo actualizan, y que
  el payload directo devuelve `sent: 1`. Por último, prueba el service worker
  con un evento `push` sintético y un `notificationclick` que debe abrir
  `action_url`. Para avisos simula la respuesta de `notices`, comprueba el
  banner de mayor severidad, “Ver más”, “Descartar” y las filas de
  `announcement_reads`; para novedades simula una versión y comprueba el
  Markdown y `user_version_seen`; y para la versión mínima simula
  `global_settings` y verifica que el modal bloqueante no se cierra. Para legal
  comprueba el registro con y sin checkbox, las aceptaciones con `ip_hash`, la
  página Markdown con historial de versiones y el modal de reaceptación. Para
  vehículos guarda el perfil del
  camión, comprueba las medidas enviadas, que la altura cambia la ruta y que el
  ebici avisa sin bloquear. También recorre el shell de Ajustes en escritorio y
  móvil, guarda rendimiento, accesibilidad y privacidad, y comprueba que el
  almacenamiento suma fotos y descargas reales, y que un recorrido con altitud muestra trazado y gráfico, además del round-trip GPX. También comprueba el acceso restringido del panel, las métricas, la búsqueda y el detalle de usuarios, Premium y roles, la auditoría con filtros, el borrado en cascada, la publicación legal con re-aceptación, el editor Markdown, la publicación de versiones, la cola de moderación, los tickets, el baneo temporal, el formulario de soporte con adjunto y el prompt de instalación PWA y los accesos a ruta desde un lugar o un punto marcado, con el origen en la ubicación actual. Son **86 pruebas E2E**. Para
  ejecutarlas deben estar
  encendidos Supabase, Mailhog, `mail-templates` y `functions`, y el equipo
  necesita internet para los tiles. En simple: es como si una persona abriera
  las páginas y recorriera el flujo real.
- **`pnpm routing:test`** habla con Valhalla de verdad: calcula rutas en walk,
  bike, car, truck y ebike, comprueba que el desnivel sea positivo en
  caminar/bici, valida que el TSP mantenga el origen y el destino y reordene
  tres paradas, traza túneles/puentes sobre una ruta y comprueba que la isocrona
  sea GeoJSON. Son **5 pruebas en vivo**. Necesita `pnpm valhalla:up` y los
  datos de elevación.
- **`pnpm db:check`** revisa las 22 tablas, RLS, funciones, triggers, semillas,
  buckets y políticas de Storage. En simple: es el control de calidad de la
  base de datos.
- **`pnpm db:rls-test`** crea usuarios temporales y comprueba que A no lee a B,
  que los documentos legales están protegidos, que las fotos privadas no se
  filtran, que las fotos públicas aprobadas sí se comparten, que se pueden
  reportar, que tres reportes sin resolver marcan la foto como `flagged` y
  ocultan su lectura pública, que resolver un reporte evita falsos positivos,
  que el rechazo crea un aviso para el dueño, que el borrado suave oculta la
  foto pública, que el límite de 2 MB se respeta y que el TTL de 24 horas
  bloquea la descarga. También comprueba que el perfil de vehículo es privado,
  que debe ser un objeto JSON, que los ajustes de vista de maniobra son privados,
  que la distancia debe estar entre 100 y 1000 m, que A puede guardar y
  descargar su marcador, que B no puede leerlo ni descargarlo, que la escala
  debe estar entre 0.5 y 2.0, que A puede guardar sus ajustes de voz, que B no
  puede leerlos y que `voice_rate` debe estar entre 0.7 y 1.3. También comprueba
  que la accesibilidad y el consentimiento de ubicación son privados, que A
  puede guardar la visibilidad de su perfil y que solo admite `private` o
  `public`. Para mapas sin
  conexión comprueba que una región pública se lee sin sesión, que A crea una
  zona privada con su bbox calculada, que B no puede leerla, editarla ni
  borrarla, que una cuenta normal no puede editar ni crear regiones públicas,
  que A guarda su progreso de descarga, que B no lo ve y que el progreso debe
  estar entre 0 y 100. Para notificaciones comprueba que A solo ve sus avisos,
  que B no lee sus preferencias, que A solo puede actualizar `read_at`, que los
  avisos caducados se ocultan, que la función de push respeta categoría,
  silencio e interruptor general, y que una cuenta normal no puede llamarla.
  Para avisos comprueba el historial para cuentas, que los invitados no ven los
  archivados, que A no puede crear descartes para B y que las versiones vistas
  son privadas. También publica una versión estable y confirma el aviso
  automático de categoría `updates`; después limpia las notificaciones y
  restaura `current_version`. Para legal comprueba que los invitados pueden leer
  el historial, que el navegador no puede escribir aceptaciones, que
  `accept-legal` guarda un hash de IP, que una versión nueva conserva la
  aceptación anterior y que B no lee las aceptaciones de A. Para los marcadores
  personales comprueba que A crea, lee, edita y elimina los suyos, que B y el
  admin no pueden leerlos ni cambiarlos, que el slug debe ser `personal-*`, que
  la imagen debe vivir en la carpeta del dueño, que la imagen es privada y que
  al borrar el marcador sus lugares quedan sin categoría. Para el panel
  comprueba que una cuenta normal no puede leer métricas, usuarios, detalle ni
  auditoría, que un admin activa Premium y queda auditado, que no puede cambiar
  roles ni por REST ni por RPC, que un super-admin promueve y degrada, que no
  puede cambiarse el rol a sí mismo y que no se puede asignar `super_admin`
  desde el panel. También comprueba que una cuenta normal no crea avisos ni
  categorías, que un admin publica contenido legal, lo desactiva y deja
  auditoría, que una nueva versión legal desactiva la anterior, que publicar una
  versión actualiza `current_version` y avisa, que aprobar una foto cambia su
  estado, que resolver un reporte rechaza la foto y cierra los demás reportes,
  que responder un ticket lo pasa a `in_progress`, que un admin puede asignar y
  cambiar el estado, que la persona del ticket no puede leer `admin_notes` por
  REST pero sí por la RPC de soporte, que el navegador no puede insertar tickets
  directamente, que el bucket `_support` queda privado y que resolver un ticket
  crea un aviso. También valida el baneo temporal o permanente y su reversión.
  Son **206 comprobaciones**. Limpia todo al terminar.
- **TypeScript** revisa que los datos tengan el tipo correcto.
- **Zod** revisa los datos en tiempo de ejecución.

---

## 13. Créditos legales

El mapa siempre muestra:

**© OpenStreetMap contributors**
→ https://www.openstreetmap.org/copyright

El botón **i** del mapa abre la lista completa: OpenStreetMap, Overpass API,
OpenFreeMap / OpenMapTiles, Sentinel-2 cloudless de EOX, AWS Terrain Tiles,
Valhalla, Nominatim, Wikipedia y Piper. En el estilo satélite, el crédito de EOX también
queda visible junto al de OpenStreetMap. Los lugares muestran en su ficha que
los datos vienen de OpenStreetMap.

---

## 14. Git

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
