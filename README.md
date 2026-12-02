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
   contraseña, y verás el panel de Supabase.

4. **La app abre:** entra a http://localhost:5173. Debes ver el texto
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

7. **La prueba de navegador pasa** (abre la app de verdad, revisa el mapa y el
   crédito):

   ```bash
   pnpm test:e2e
   ```

   La primera vez en otro equipo hay que descargar Chromium:

   ```bash
   pnpm test:e2e:install
   ```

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
pnpm supabase:reset  # borrar datos y empezar de cero (¡cuidado!)
pnpm test            # pruebas rápidas (Vitest)
pnpm test:e2e        # prueba la pantalla en un navegador real (Playwright)
pnpm typecheck       # revisar tipos de TypeScript
pnpm build           # compilar para producción
```

`pnpm supabase:reset` borra la base de datos y los archivos subidos. Úsalo solo
cuando quieras empezar limpio.

---

## 5. Qué hay dentro

```text
Nortia/
├─ apps/
│  ├─ web/            # la app de mapas (React + Vite + MapLibre)
│  └─ admin/          # el panel del equipo
├─ packages/
│  └─ shared/         # datos y reglas que comparten las dos apps
├─ infra/
│  ├─ docker-compose.yml
│  ├─ scripts/init.sh
│  └─ volumes/        # configuración de Supabase
├─ design/
│  └─ README.md       # cómo diseñar con Google Stitch
├─ .env.example       # plantilla de configuración
└─ README.md
```

El paquete `shared` usa **Zod** para validar datos. En simple: Zod es un
"revisor" que avisa si un dato viene mal escrito antes de que llegue a la app.
La ciudad inicial ya está validada ahí.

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

## 7. Google Stitch

La clave de Stitch **no se usa dentro de la app**. Vive en la configuración del
servidor MCP de tu editor. En `.env` guardamos una copia de referencia para que
no se te pierda:

```env
STITCH_API_KEY=tu-clave-aqui
```

El flujo para una pantalla nueva está en [`design/README.md`](design/README.md).
Cuando Stitch genere `DESIGN.md`, sus colores, tipografías y espaciados se
copiarán a los tokens de Tailwind (`@theme` en `src/index.css`).

---

## 8. Si algo no funciona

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

**Stitch dice "API key not valid"**

La clave del servidor MCP de tu editor no es válida. La app no se ve afectada.
Pega una clave nueva en la configuración MCP y reinicia el editor. También puedes
dejarla en `.env` como referencia.

---

## 9. Pruebas y calidad

- **Vitest** prueba la configuración de la ciudad y del mapa. En simple: revisa
  que los datos clave no se rompan.
- **Playwright** abre la app en un navegador de verdad y comprueba que el título,
  la ciudad, el mapa y el crédito de OpenStreetMap estén visibles, sin errores en
  la consola. En simple: es como si una persona abriera la página y revisara que
  todo esté ahí.
- **TypeScript** revisa que los datos tengan el tipo correcto.
- **Zod** revisa los datos en tiempo de ejecución.

---

## 10. Créditos legales

El mapa siempre muestra:

**© OpenStreetMap contributors**
→ https://www.openstreetmap.org/copyright

Más adelante, el botón **i** del mapa tendrá la lista completa: OpenStreetMap,
Valhalla, Wikipedia y Piper.

---

## 11. Git

El proyecto ya tiene su primer commit local. Para conectarlo a GitHub:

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
