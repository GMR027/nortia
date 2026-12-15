# Diseño con Google Stitch

El sistema **Nortia · Mercedes 2013** ya está creado en Stitch:
https://stitch.withgoogle.com/projects/12199248311642043325

Las pantallas de autenticación, onboarding, seguridad y aviso para invitados
viven en el proyecto **Nortia · Pantallas**:
https://stitch.withgoogle.com/projects/816058515176461134
El sistema usado allí es `assets/a304e3be7aed44a4bde12ae51f5b3c34` (Nortia).

Las pantallas de esta parte son: **Ajustes · Seguridad**, **Verificación en dos
pasos**, **Activar app de autenticación**, **Códigos de respaldo**, **Activar
protección por correo**, **Dispositivos y sesiones**, **Ajustes · Perfil**,
**Ajustes · Zona de peligro**, **Exportación lista**, **Confirmar eliminación de
cuenta**, **Mapa principal**, **Créditos e información**, **Ajustes · Mapa**,
**Mapa con lugares y filtros**, **Ficha de lugar seleccionado**, **Mis lugares**,
**Nuevo/editar lugar**, **Detalle con galería**, **Mapa con lugares guardados**,
**Detalle con moderación de fotos**, **Planificador de rutas** (escritorio),
**Planificador de rutas móvil**, **Navegación turn-by-turn** (escritorio),
**Navegación turn-by-turn móvil**, **Ajustes · Vehículo** (escritorio),
**Ajustes · Vehículo móvil**, **Ajustes · Navegación** (escritorio),
**Ajustes · Navegación móvil**, **Navegación · Vista de cruce dividida**
(escritorio), **Navegación · Vista de cruce dividida móvil**,
**Navegación · Vista de cruce a pantalla completa** (escritorio),
**Navegación · Vista de cruce a pantalla completa móvil**,
**Ajustes · Marcador** (escritorio), **Ajustes · Marcador móvil**,
**Navegación · Marcador personalizado** (escritorio),
**Navegación · Marcador personalizado móvil**, **Ajustes · Voz** (escritorio),
**Ajustes · Voz móvil**, **Navegación · voz natural** (escritorio),
**Navegación · voz natural móvil**, **Ajustes · Mapas sin conexión**
(escritorio), **Ajustes · Mapas sin conexión móvil**, **Dibujar una zona**
(escritorio), **Dibujar una zona móvil**, **Mapa · modo offline** (escritorio),
**Mapa · modo offline móvil**, **Pendientes de sincronizar** (escritorio),
**Pendientes de sincronizar móvil**, **Detalle con fotos pendientes**
(escritorio), **Detalle con fotos pendientes móvil**, **Recorridos**
(escritorio), **Recorridos móvil**, **Centro de notificaciones** (escritorio),
**Centro de notificaciones móvil**, **Ajustes · Notificaciones** (escritorio),
**Ajustes · Notificaciones móvil**, **Permiso push denegado** (escritorio),
**Permiso push denegado móvil**, **Banner de aviso en el mapa** (escritorio),
**Banner de aviso en el mapa móvil**, **Historial de avisos** (escritorio),
**Historial de avisos móvil**, **Novedades** (escritorio), **Novedades móvil**,
**Actualización obligatoria** (escritorio), **Actualización obligatoria
móvil**, **Crear cuenta con aceptación legal** (escritorio), **Crear cuenta con
aceptación legal móvil**, **Legal** (escritorio), **Legal móvil**, **Revisión
de documentos legales** (escritorio) y **Revisión de documentos legales móvil**.
En esta fase se añadieron **Ajustes · Shell de escritorio**, **Ajustes · Shell
móvil con menú abierto**, **Ajustes · Rendimiento** (escritorio y móvil),
**Ajustes · Accesibilidad** (escritorio y móvil), **Ajustes · Almacenamiento**
(escritorio y móvil), **Ajustes · Privacidad** (escritorio y móvil) y
**Ajustes · Acerca de** (escritorio y móvil), **Ajustes · Vista de maniobra
con preview** (escritorio y móvil), **Ajustes · Marcador con imagen
personalizada** (escritorio y móvil), **Grabar recorrido** (escritorio y móvil),
**Detalle de recorrido** (escritorio y móvil) e **Importar GPX** (escritorio y
móvil).

En esta fase se añadieron **Acceso administración** (escritorio y móvil),
**Admin · Resumen** (escritorio y móvil), **Admin · Usuarios** (escritorio y
móvil), **Admin · Detalle de usuario** (escritorio) y **Auditoría**
(escritorio).

En 15.2 se añadieron **Contenido · Legal** (escritorio y móvil), **Editor de
documento legal** (escritorio), **Contenido · Versiones** (escritorio),
**Moderación · Fotos** (escritorio y móvil), **Moderación · Reportes**
(escritorio), **Tickets** (escritorio y móvil), **Detalle de ticket**
(escritorio) y **Banear cuenta** (escritorio).

En 16.2 se añadieron **Soporte** (escritorio y móvil), **Ticket enviado**,
**Mis tickets** (escritorio y móvil), **Detalle de ticket con adjunto** y
**Notificación de ticket resuelto**.

En 17.1 se añadieron el **Icono de aplicación Nortia**, **Ajustes · Acerca de ·
Instalar aplicación** (escritorio y móvil), **Instalar en iPhone o iPad** y
**Acerca de · Nortia está instalada**.

En el rediseño del panel del mapa se añadió **Mapa principal · Panel flotante
rediseñado (Oscuro)** en **Nortia · Pantallas**: tarjeta flotante de 540 px con
navegación y utilidades en la fila superior, título y subtítulo compactos,
acciones principales agrupadas y fila de cuenta separada por un divisor.

En esta ronda se actualizaron **Ficha de lugar OSM · El Tesoro** (escritorio y
móvil) y **Punto seleccionado en el mapa**, ambos con la acción **Calcular
ruta**. El planificador añade el estado **Obteniendo tu ubicación…**, rellena
**Mi ubicación** como origen y calcula la ruta automáticamente.

1. Para una pantalla nueva, abre **Nortia · Pantallas** (o crea un proyecto),
   describe la pantalla en español y usa el sistema de Nortia para generarla.
2. Pide la exportación **React + Vite + TypeScript** y guarda el código en `apps/web` o `apps/admin`, según la pantalla.
3. Copia los colores, tipografías y espaciados a `design/DESIGN.md` y a `packages/shared/src/styles/tokens.css`; las clases se exponen en `apps/*/tailwind.config.ts`.

La clave de Stitch vive en la configuración MCP de tu editor, no dentro de la app.
En `.env` solo guardamos una copia de referencia (`STITCH_API_KEY`).
