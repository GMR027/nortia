# Diseño con Google Stitch

El sistema **Nortia · Mercedes 2013** ya está creado en Stitch:
https://stitch.withgoogle.com/projects/12199248311642043325

1. Para una pantalla nueva, abre ese proyecto (o crea uno), describe la pantalla en español y genera el diseño con el sistema de Nortia.
2. Pide la exportación **React + Vite + TypeScript** y guarda el código en `apps/web` o `apps/admin`, según la pantalla.
3. Copia los colores, tipografías y espaciados a `design/DESIGN.md` y a `packages/shared/src/styles/tokens.css`; las clases se exponen en `apps/*/tailwind.config.ts`.

La clave de Stitch vive en la configuración MCP de tu editor, no dentro de la app.
En `.env` solo guardamos una copia de referencia (`STITCH_API_KEY`).
