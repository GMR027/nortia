# Nortia · Sistema de diseño

> Generado y guardado con Google Stitch.
> Proyecto: `projects/12199248311642043325` · Sistema: `assets/14975675800963080260`
> Pantallas: `projects/816058515176461134` · Sistema: `assets/a304e3be7aed44a4bde12ae51f5b3c34`

**Versión:** 1.5

## 1. Dirección

Nortia se siente como la navegación de un Mercedes-Benz de 2013: sobria, precisa y tranquila. La información importante aparece de inmediato; lo demás se aparta. El mapa es nocturno, con azul profundo y grises cálidos. El amarillo identifica las vías principales y las acciones; las secundarias usan un arena tenue y las demás vías son grises. La línea de ruta usa el color del modo.

Principios:
1. Legibilidad antes que espectáculo.
2. Un solo acento fuerte: el amarillo de acción y de las vías principales. La ruta activa usa el color del modo.
3. Alto contraste y objetivos táctiles de 44 px como mínimo.
4. El color nunca es la única señal: siempre va acompañado de texto o icono.
5. Movimiento corto y discreto; se apaga en equipos de gama baja o con movimiento reducido.

## 2. Paleta

| Token | Hex | Uso |
| --- | --- | --- |
| mercedes-navy | #0b1a2b | Fondo principal y superficies de mapa. |
| mercedes-navy-deep | #07111c | Fondo profundo, barra superior, paneles. |
| mercedes-graphite | #1a2430 | Superficie elevada, tarjetas. |
| mercedes-steel | #2b3a49 | Bordes y separadores. |
| mercedes-silver | #aab6c2 | Texto secundario. |
| mercedes-mist | #d7dde2 | Texto de apoyo y etiquetas. |
| mercedes-paper | #f4f1e8 | Texto principal. |
| mercedes-amber | #f2c200 | Acción principal, foco, pestaña activa y vías principales. |
| mercedes-amber-soft | #ffd84d | Hover y estados activos del amarillo. |
| mercedes-blue-gray | #5c7186 | Acento moderno de UI, bordes activos. |
| mercedes-blue-gray-soft | #8fa3b5 | Acento de texto sobre azul. |
| meridiano-focus | #9cc4ff | Anillo de foco y ubicación actual. |
| route-walk | #2f9e6f | Línea de ruta a pie. |
| route-bike | #38bdf8 | Línea de ruta en bici. |
| route-car | #1d4ed8 | Línea de ruta en auto. |
| success | #2f9e6f | Confirmaciones. |
| warning | #e0a100 | Avisos. |
| danger | #c44545 | Errores y acciones destructivas. |

Reglas:
- Texto principal sobre navy: paper (#f4f1e8). Contraste alto.
- Texto sobre amarillo: navy-deep o #1b1600. Nunca blanco.
- Texto secundario: silver, solo sobre navy o graphite.
- El azul-gris se usa para acentos de UI, no para texto pequeño.
- Prohibido usar el amarillo como fondo de bloques grandes.

## 3. Tipografía

Familia: **Inter** (variable), con respaldo en Segoe UI, system-ui y sans-serif.

| Nivel | Tamaño | Peso | Altura | Uso |
| --- | --- | --- | --- | --- |
| display | 40 px | 600 | 1.1 | Bienvenida, cifras grandes. |
| headline | 32 px | 600 | 1.2 | Título de pantalla. |
| title | 24 px | 600 | 1.3 | Título de panel. |
| body-large | 18 px | 400 | 1.5 | Texto principal en escritorio. |
| body | 16 px | 400 | 1.5 | Texto principal en móvil. |
| label | 16 px | 600 | 1.4 | Botones, pestañas, campos. |
| caption | 16 px | 500 | 1.4 | Créditos y metadatos en móvil; 14 px permitido solo en escritorio. |

Reglas:
- En móvil, ningún texto funcional baja de 16 px.
- Títulos con letter-spacing -0.01em; etiquetas en mayúsculas con 0.06em.
- No usar más de dos pesos en una misma tarjeta.

## 4. Espaciado, radios y sombras

Escala: 4, 8, 12, 16, 24, 32, 48, 64 px.
- Margen de pantalla: 16 px móvil, 24 px tableta, 32 px escritorio.
- Relleno de tarjeta: 16 px móvil, 24 px escritorio.
- Separación entre bloques: 16 o 24 px.
- Objetivo táctil mínimo: 44 x 44 px.

Radios: 4 px chips, 8 px botones y campos, 12 px tarjetas, 16 px hojas, full para píldoras y avatares.

Sombras:
- panel: 0 12px 32px rgba(0, 0, 0, 0.35)
- flotante: 0 8px 24px rgba(0, 0, 0, 0.28)
- Nunca sombras de colores ni brillos.

## 5. Componentes

**Botón principal:** fondo amber, texto navy-deep, radio 8, altura mínima 44, label 16/600, relleno 12x20. Hover amber-soft. Foco con anillo meridiano-focus de 2 px.

**Botón secundario:** fondo transparente, borde 1 px steel, texto paper. Hover graphite. Mismo tamaño y foco.

**Panel de mapa:** fondo graphite al 96 %, borde 1 px steel, radio 12, sombra panel. Título title; cuerpo body; acciones separadas por 12 px.

**Chip de estado:** fondo navy-deep, borde steel, texto mist, radio full, altura 32 mínima. Siempre con texto; el color acompaña, no sustituye.

**Selector de idioma:** control segmentado o select de 44 px de alto, fondo graphite, borde steel, texto paper. Opciones con nombre completo: Español, English. Nunca solo banderas.

**Botón de información (i):** circular de 44 px, fondo graphite, borde steel, texto paper, etiqueta accesible "Información y créditos".

**Crédito de OpenStreetMap:** siempre visible en la esquina inferior derecha del mapa, fondo navy-deep al 90 %, texto paper, enlace subrayado. En móvil, 16 px.

**Campana de notificaciones:** botón cuadrado de 48 px, fondo navy, borde steel y campana paper. El contador es una píldora amber con texto navy-deep; muestra `99+` cuando hace falta. El botón lleva `aria-label` con el número de avisos sin leer y el panel se abre debajo, alineado a la derecha de la campana. En móvil, la campana va al final de la barra superior y el panel se convierte en una hoja inferior de hasta 85 dvh.

**Panel de avisos:** fondo graphite, borde steel, radio 12, sombra panel, 448 px de ancho en escritorio. Cabecera con título y acción **Marcar todas como leídas**; chips de filtro con el mismo lenguaje que los filtros del mapa. Los avisos se agrupan por **Hoy**, **Ayer**, **Esta semana** y **Anteriores**. Cada fila muestra un icono circular de categoría, título en paper, cuerpo en silver, hora y un punto amber si no se ha leído. Los avisos leídos bajan el contraste. El pie enlaza a los ajustes y recuerda que se guardan 30 días.

**Preferencias de notificaciones:** tarjetas con el mismo patrón que el resto de Ajustes. Cada categoría es una fila con interruptor. El push tiene un interruptor general y una fila para el dispositivo actual con estado y botón de activar o desactivar. El horario de silencio usa dos campos de hora, muestra la zona horaria del navegador y avisa cuando el silencio está activo. Los permisos denegados, los navegadores sin soporte y la falta de configuración se explican con texto, nunca solo con color.

**Shell de Ajustes:** en escritorio, barra lateral fija de 18 rem con fondo grafito, borde steel, enlace **Volver al mapa**, marca Nortia y título **Ajustes**. La navegación se agrupa en **Cuenta** (Perfil, Seguridad, Notificaciones), **Navegación** (Vista de maniobra, Marcador, Vehículo), **Mapas** (Mapa, Voz, Sin conexión, Almacenamiento), **Experiencia** (Rendimiento, Accesibilidad) y **Privacidad y soporte** (Privacidad, Legal, Acerca de, Zona de peligro). Cada fila mide 48 px, lleva icono lineal y la sección activa se rellena de amarillo con texto azul profundo. El contenido conserva el banner de avisos en la parte superior. En móvil, la barra lateral desaparece, la cabecera muestra flecha atrás, título y botón de menú, y la navegación se abre como tarjeta desplegable; al elegir una sección se cierra sola. El foco visible y el área táctil de 48 px se mantienen en ambos tamaños.

**Rendimiento:** tres tarjetas apiladas —**Automático**, **Modo rápido** y **Más detalle**— con una línea de explicación cada una. La seleccionada usa borde y check amarillos. Al elegir se guarda `user_settings.performance_mode` y el mapa cambia sin recargar. Debajo se indica el perfil resuelto para el dispositivo.

**Accesibilidad:** tres filas interruptor de 48 px: **Texto más grande**, **Alto contraste** y **Reducir animaciones**. Los cambios se aplican al instante sobre `<html>` con `data-text-size="large"`, `data-contrast="high"` y `data-reduce-motion="true"`; se guardan en `a11y_text_large`, `a11y_high_contrast` y `a11y_reduce_motion`. El aviso de éxito usa texto además de color.

**Almacenamiento:** tarjeta **Uso total** con la suma real de `photos.size_bytes` y `offline_downloads.downloaded_bytes`, barra de cuota, porcentaje, plan gratuito y espacio restante. Debajo, dos tarjetas con el desglose de fotos y mapas descargados, número de elementos y enlaces **Gestionar fotos** (`/places`) y **Gestionar descargas** (`/settings/offline`). La cuota sale de `global_settings`: 500 MB gratis y 2 GB premium.

**Privacidad:** tarjeta **Ubicación** con consentimiento explícito; si se apaga, navegación y recorridos no inician el GPS y muestran un aviso. Tarjeta **Visibilidad del perfil** con radios **Privado** y **Público**, guardados en `profiles.profile_visibility`. Tarjeta **Descargar mis datos** que enlaza a la exportación ZIP de Zona de peligro.

**Legal:** lista de documentos vigentes con versión, fecha y estado **Aceptado el…** o **Pendiente de aceptación**. Cada fila abre `/legal/:type`; las aceptaciones solo las escribe el servidor.

**Acerca de:** versión (`__APP_VERSION__`), canal **Estable**, acceso a **Novedades**, enlaces a los cuatro documentos legales y correo de soporte `soporte@nortia.local` con `mailto:`.

**Banner de avisos:** tarjeta compacta en la parte superior del mapa y de Ajustes. Usa un icono y una etiqueta de severidad —Información en azul-gris, Aviso en ámbar, Crítico en rojo—, título en paper, cuerpo en silver y dos acciones: **Ver más** en amarillo y **Descartar** con borde. No tapa el contenido: empuja la tarjeta del mapa hacia abajo. En móvil, las acciones se apilan.

**Historial de avisos:** página `/announcements` con el mismo ancho que Ajustes. Cada aviso es una tarjeta con chip de severidad, estado **Activo/Finalizado**, fechas, cuerpo y enlace. El aviso que abre el banner se resalta con borde amarillo. Los invitados ven un aviso para entrar y solo los avisos activos.

**Novedades:** página `/whats-new` con tarjetas por versión. Cabecera con `vX.Y.Z`, fecha y chip **Visto**; el changelog se renderiza como Markdown (títulos, listas, enlaces y código) con la tipografía y los colores del sistema. La versión enlazada desde una notificación se resalta.

**Actualización obligatoria:** modal global bloqueante, sin botón de cerrar. Fondo navy con velo, tarjeta centrada, icono de actualización, comparación de versión instalada/mínima/última y un único botón principal **Actualizar ahora**. Escape y Tab quedan atrapados en el botón.

**Registro con aceptación legal:** el formulario mantiene el patrón de AuthLayout. Antes del botón principal hay un bloque con checkbox, el texto “He leído y acepto los documentos legales” y enlaces en amarillo a Términos, Privacidad, Cookies y Aviso legal. El error por no marcar la casilla se muestra debajo, con texto rojo y `role="alert"`. Los enlaces abren el documento en otra pestaña para no perder lo escrito.

**Página legal:** `/legal/:type` usa una tarjeta de lectura centrada, navegación de cuatro documentos en chips y un selector de versión con la fecha. El contenido Markdown usa el plugin de tipografía con la paleta oscura: encabezados paper, cuerpo silver, listas con viñetas amarillas y enlaces amarillos subrayados. La versión vigente lleva la etiqueta **Vigente**.

**Reaceptación legal:** modal global bloqueante con el mismo velo y tarjeta que la actualización. Lista los documentos nuevos con versión, fecha y enlace para leerlos en otra pestaña. Checkbox obligatorio y botón **Aceptar y continuar**. No tiene botón de cerrar; Escape y Tab quedan atrapados. En `/legal/*` el modal no se muestra para poder leer el documento.

## 6. Mapa

Estilo **Nortia Design** (claro, por defecto):

| Uso | Hex |
| --- | --- |
| Fondo / papel | `#e8e6df` |
| Agua | `#9fc4d4` |
| Costa | `#7fa9bc` |
| Edificios | `#d8d3c7` / contorno `#b8b2a5` |
| Vía principal | `#f2c200` / borde `#b88900` |
| Vía secundaria | `#d9c393` / borde `#a99462` |
| Vía terciaria | `#cfcfcd` / borde `#a3a3a1` |
| Vía menor | `#c7c7c7` / borde `#a6a6a6` |
| Vía de servicio | `#dcdcdc` |
| Ruta (base) | `#ffd60a` / halo `#f2c200` |
| Ruta a pie | `#2f9e6f` |
| Ruta en bici | `#38bdf8` |
| Ruta en auto | `#1d4ed8` |
| Etiquetas de vía | `#3b3b3b` / halo `#ffffff` |

- **Noche:** fondo `#051425`, agua `#07243a`, edificios `#16222e` con contorno `#2c3a4c`, vía principal `#f2c200`, secundaria arena tenue `#9c8c68`, terciaria `#4b5c6d` y menores `#3b4a59`/`#2f3d4b`, con etiquetas `#d5e3fb` y halo `#051425`.
- **Satélite:** Sentinel-2 cloudless de EOX con cielo, etiquetas blancas más grandes y halo `#07111c`.
- Ruta: color del modo, 7 px, borde blanco de 10 px y halo del mismo color de 16 px. La capa base de los estilos es ámbar; el planificador la recolorea en runtime.
- Etiquetas de vía en cuatro capas: principal (10.5+), secundaria (11.5+), terciaria (12.5+) y menor (13.5+), con tamaños de 11 a 20 px.
- Cielo y luz: `sky` y `light` en los tres estilos; el cielo se nota al inclinar el mapa en 3D.
- Ubicación actual: `#9cc4ff` con halo navy-deep.
- **3D disponible:** botón en el mapa, inicia en 2D y usa relieve AWS Terrain. Los edificios tienen relleno, contorno y extrusión con degradado vertical.
- **Rotación activa:** la brújula vuelve al norte. El amarillo no se usa para edificios, agua ni zonas.
- **Tamaño de marcadores:** en **Ajustes → Mapa**, deslizador de 0.5× a 2.0× en pasos de 0.1× (inicial 1.0×) con vista previa de un lugar guardado y un POI. Escala los marcadores de lugares guardados (36 px base), los POI (32 px base), el anillo de selección, los grupos y su número. Se guarda en `user_settings.map_marker_size` y en `nortia.map.preferences` para invitados.
- **Panel superior del mapa (rediseño Stitch):** tarjeta flotante arriba a la izquierda de máximo 540 px, fondo elevado al 95 %, borde steel, radio 16 px y sombra suave. Fila superior con eyebrow ámbar, enlaces **Mis lugares** y **Recorridos**, selector de idioma con icono de globo y campana de notificaciones. Título de 22 px en negrita y subtítulo de 14 px; acciones en fila con **Guardar lugar** como CTA ámbar dominante, **Lugares** con contador y **Ruta** como botones secundarios; fila inferior separada por un divisor con saludo a la izquierda y **Ajustes** / **Salir** a la derecha. Todos los controles miden al menos 44 px y usan estados hover/foco coherentes. En móvil la navegación y utilidades caben en una fila y las acciones se envuelven sin tapar los controles del mapa.

**Lugares de OpenStreetMap (POIs):**

- Marcador: círculo base de 32 px (0.95× en perfil alto y 0.82× en medio/bajo), fondo navy-deep `#0b1a2b`, borde amber `#f2c200` de 2 px e icono lucide amber. Se multiplica por el **Tamaño de marcadores** (0.5×–2.0×) y se rasteriza a 64 px para no pixelar.
- Seleccionado: anillo amber de 3 px alrededor del marcador; su radio (19 px base) escala con el tamaño de marcadores.
- Grupo (cluster): círculo amber `#f2c200` de 16–25 px base según cantidad, número navy-deep, borde navy-deep de 2 px; radio y número escalan con el tamaño de marcadores. Radio de agrupación 50 y apertura al zoom 15.
- Límites: 150 lugares en perfil alto; 50 en medio y bajo.
- Panel de filtros: hoja inferior en móvil (máximo 82 % de la pantalla) y panel lateral de 24 rem en escritorio; fondo `#16222e`, borde steel, filas de 48 px y casillas de 24 px con acento amber.
- Ficha de lugar: tarjeta flotante inferior, icono de 48 px sobre amber, nombre en title, categoría en chip, dirección en texto secundario y dos acciones: **Calcular ruta** en amber y **Guardar lugar** con borde. En móvil se apilan.
- Punto seleccionado: tarjeta con coordenadas, acción **Cerrar punto** y botón amber **Calcular ruta**.
- El texto de los lugares nunca sustituye al crédito de OpenStreetMap.

**Lugares guardados y fotos:**

- Lista `/places`: tarjetas con miniatura de 96 px, nombre en title, chip de categoría con avatar del icono o imagen del marcador, dirección, etiquetas y contador de fotos.
- Pendiente de subir: tarjeta con borde punteado amber, badge **Pendiente de subir** y acciones **Reintentar** / **Quitar**.
- Formulario: campos de 48 px, mini-mapa de 224 px con marcador amber, etiquetas como chips, interruptor de favorito y cuadrícula de fotos de 3 columnas en móvil. El selector de categoría agrupa **Categorías generales** y **Mis marcadores**, muestra el avatar de la selección y ofrece **Crear marcador** sin salir del formulario.
- Fotos: máximo 10 por lugar, JPEG de 1600 px y menos de 500 KB. La galería usa cuadrícula de 3 columnas y lightbox a pantalla completa.
- Ficha de lugar: nombre, categoría con avatar, dirección, etiquetas, favorito, editar, eliminar y galería.
- Marcadores del mapa: favorito en amber con estrella navy; lugar normal en navy con bookmark paper; pendiente con borde amber punteado. Si el lugar tiene categoría o marcador personal, el centro muestra su icono o la imagen recortada en círculo; si no, el icono genérico. Miden 36 px base, se dibujan a 72 px y escalan de 0.5× a 2.0× según el ajuste **Tamaño de marcadores** de **Ajustes → Mapa**.
- Los botones destructivos usan texto explícito y confirmación; nunca solo un icono.

**Marcadores personales de lugares:**

- Ruta `/places/markers`, accesible desde **Mis marcadores** en `/places`, en la navegación de Ajustes y desde **Crear marcador** en el formulario del lugar. Título **Mis marcadores**, subtítulo explicativo y CTA **Nuevo marcador**; máximo 50 por cuenta.
- Lista con avatar circular de 56 px (imagen personalizada o icono integrado), nombre, contador de lugares que lo usan y acciones **Editar** / **Eliminar**. Estado vacío con invitación a crear el primero.
- Diálogo de creación/edición: nombre de hasta 40 caracteres, rejilla de iconos integrados, vista previa circular y carga de imagen PNG/WebP de 64–1024 px y máximo 2 MB. La imagen se recorta a PNG 256×256 con fondo transparente, sustituye al icono y se puede quitar; se cachea sin conexión. Errores claros de tipo, tamaño, dimensiones, transparencia y lectura.
- Al eliminar, la confirmación indica cuántos lugares usan el marcador y advierte de que quedarán sin marcador y volverán al icono genérico.
- En Android la lista y el editor siguen el mismo flujo en Material 3; el mapa usa una capa de símbolos con miniaturas circulares, clic para abrir el detalle y conserva las variantes favorito/pendiente y el perfil de color.

**Estados de moderación de fotos:**

- **En revisión:** borde amber, texto amber, fondo navy.
- **Aprobada:** borde y texto verdes.
- **Rechazada:** borde y texto rojos.
- **Reportada:** borde y texto naranjas.
- **Oculta:** borde steel, texto mist.
- El badge aparece sobre la miniatura y en el lightbox. El dueño ve todos los estados; la vista pública solo admite aprobadas.
- El diálogo de reporte usa motivos claros: **Desnudos**, **Violencia**, **Spam** y **Otro**, con la nota “La foto reportada deja de mostrarse en público”.

**Planificador de ruta:**

- Entrada: botón **Ruta** en la cabecera del mapa.
- Panel lateral derecho de 26 rem en escritorio; hoja inferior de hasta 88 % en móvil. Fondo `#16222e`, borde steel, tarjetas de 16 px y tipografía Noto Sans.
- Campos de origen, destino y hasta 3 paradas intermedias. Autocompletado con mínimo 3 letras, estados de carga, sin resultados y error.
- Al abrir desde **Calcular ruta** (ficha de lugar o punto marcado), el origen muestra un spinner y **“Obteniendo tu ubicación…”**; al resolver se rellena como **Mi ubicación** y la ruta se calcula automáticamente. Si el GPS falla o está desactivado, el origen queda libre y no se bloquea el planificador.
- Cada campo tiene un botón de **pin** para marcar el punto en el mapa. El panel se aparta y un aviso inferior pide tocar el mapa; al elegir, el punto se completa con búsqueda inversa de Nominatim.
- Selector de modo en cinco botones compactos de 56 px: **Caminar** verde `#2f9e6f`, **Bici** azul claro `#38bdf8`, **Auto** azul `#1d4ed8`, **Camión** ámbar oscuro `#b45309` y **Ebici** verde azulado `#0f766e`. El activo se rellena con el color del modo; bici usa texto navy por contraste.
- Toggles de peajes/autopistas en auto y camión; interruptor **Mantener orden** cuando hay 3 o más puntos, salvo en camión, que siempre respeta el orden.
- Camión: nota **“Usa el perfil guardado en Ajustes · Vehículo”** con enlace a **Configurar perfil**; si faltan medidas, aviso de camión estándar.
- Ebici: tarjeta ámbar de autonomía. Si falta configuración invita a **Configurar autonomía**; si la ruta supera el valor, dice **“La ruta supera la autonomía (X km). Puedes continuar.”** y no bloquea **Iniciar navegación**.
- Resumen: tiempo grande, distancia, desnivel solo en caminar/bici/ebici, nota **“Tiempo estimado sin tráfico”** y botón **Iniciar navegación**. No se muestra consumo de combustible.
- Alternativas en auto con 2 puntos: pestañas de 48 px, la activa con borde ámbar. La ruta seleccionada se dibuja más gruesa y las demás al 35 % de opacidad.
- En el mapa: línea con borde blanco, marcadores **A** (origen), **1…n** (paradas) y **B** (destino).
- Errores amables con **Reintentar**; la ruta anterior se retira si el cálculo falla.

**Ajustes de vehículo:**

- Misma cabecera y navegación de ajustes. Selector **Unidad** con los cinco modos (**Caminar**, **Bici**, **Auto**, **Camión**, **Ebici**) sincronizado con el planificador de rutas mediante `?mode=` y `localStorage` (`nortia.travelMode`). Al cambiar de unidad se actualiza la tarjeta visible.
- **Camión** muestra campos de altura (m), peso (t), ancho (m) y largo (m) en dos columnas; placeholders 3.8, 12, 2.4 y 8.
- **Ebici** muestra autonomía en km y la nota de que el aviso no bloquea la ruta.
- **Caminar**, **Bici** y **Auto** muestran **Sin configuración adicional** y no ofrecen guardar perfil.
- Aviso informativo: el tráfico histórico no está disponible; los tiempos se muestran sin datos.
- Botón **Guardar perfil** ámbar de 48 px; estados de guardado, éxito y error con texto, no solo color.
- En móvil, campos en dos columnas compactas y navegación de ajustes desplazable.

**Navegación turn-by-turn:**

- Mapa a pantalla completa en 3D, pitch 45° y rumbo dinámico. La cámara sigue al usuario; al mover el mapa se desfija y aparece **Seguir**. El botón **2D/3D** alterna la inclinación.
- Barra de progreso muy fina en la parte superior, ámbar `#f2c200`.
- Tarjeta de instrucción superior inspirada en COMAND: cabecera con reloj local y nombre de la vía actual en mayúsculas (truncado con elipsis), separada por un divisor; debajo, icono grande en círculo ámbar con halo, etiqueta **Próxima maniobra**, distancia **“En 350 m”** en title e instrucción en body. Fondo navy, borde steel, radio de 16 px y `role="status"` solo en el bloque de maniobra para no anunciar el reloj.
- Barra inferior fija: brújula circular con aguja que gira según el rumbo (al pulsarla orienta al norte o vuelve al rumbo), barra de escala dinámica en distancias redondas (m/km), bandera con distancia restante, reloj con ETA y duración, botón de voz y **Terminar**. Incluye el crédito de OpenStreetMap.
- Aviso descartable: **“Navegación activa, consumo alto de batería”**, con icono de batería ámbar.
- Desvío: cada 10 s se comprueba la distancia; la tarjeta **“Estás fuera de la ruta”** muestra **“Estamos calculando una ruta nueva…”** mientras recalcula sola. Si falla, **Recalcular** queda disponible y se espera 30 s antes de otro intento automático.
- Llegada: se detecta con la distancia al destino y la precisión del GPS (radio de 25 a 75 m). Al llegar, el mapa sustituye el pin por una bandera a cuadros **Meta**, la barra inferior muestra la bandera a cuadros y **“Ruta terminada”**, y la tarjeta superior **“Ruta terminada”** permanece visible hasta pulsar **Terminar**; se detienen voz, vista de maniobra y recálculo por desvío.
- Punto de parking temporal: desde la tarjeta de llegada, **Marcar como punto de parking** guarda la ubicación actual (o el destino como respaldo) en `localStorage` (`nortia.parking.point`) con confirmación y **Deshacer**. No caduca ni requiere cuenta y funciona sin conexión. Si la ruta termina en el punto guardado, la tarjeta muestra **“Has llegado a tu auto”** con opción de quitar el punto.
- En el mapa, el punto de parking se marca con un pin ámbar con **P** y una tarjeta de proximidad con la distancia, **Centrar en mi auto**, rutas rápidas **A pie** y **En auto** (preseleccionan el modo en el planificador) y **Quitar** con confirmación.
- **Luego:** si la maniobra siguiente llega enseguida, se muestra una fila con su icono y su calle bajo la instrucción principal y en la vista de maniobra.
- **Velocidad (auto y camión):** indicador al costado del mapa con la velocidad y, solo si se conoce, la señal del límite. Al superarlo en más de 5 km/h pasa a rojo y añade texto accesible; no suena. Desaparece la cifra tras 8 s sin GPS.
- La voz anuncia cada maniobra según la velocidad (60 s, 20 s y 4 s antes); usa Piper local o la voz del navegador y se puede silenciar.
- Marcador del usuario: icono personalizable con halo de precisión. Por defecto, flecha roja con borde blanco.
- Todo con objetivos de 44 px, alto contraste y respeto a `prefers-reduced-motion`.

**Vista de maniobra:**

- Se revisa cada **500 ms** si la próxima maniobra es compleja o si el segmento tiene túnel/puente.
- Tipos complejos: **17, 18, 19, 20, 21, 25, 26 y 27**. En **Todas** también se muestran los giros normales; se excluyen inicio, destino y “continúa recto”.
- Valores iniciales: **dividida**, posición **automática**, activación **todas las maniobras**, **200 m** y duración **hasta pasar**.
- **Dividida automática:** móvil arriba/abajo (mapa arriba, maniobra abajo) y escritorio lado a lado. La tarjeta de instrucción vive sobre el mapa.
- **Pantalla completa:** la maniobra ocupa el área del mapa, pero conserva la franja superior de instrucción y la barra inferior. El botón **Ver mapa** hace un *peek* de **3 s** y vuelve solo.
- **Desactivada:** no se muestra nada.
- **Manual:** no se abre sola; aparece **Ver vista de cruce** cuando hay una maniobra cerca.
- **Glorieta:** círculo, entrada y salida resaltada en ámbar; número de salida si Valhalla lo trae.
- **Acercamiento por etapas:** lejos (más de 260 m), media (260–90 m) y cerca (menos de 90 m). Cada etapa es una captura propia, enlazada con un fundido de 280 ms; solo avanza, y se omiten las que durarían unos metros. Mientras llega la siguiente se mantiene la anterior.
- **Carriles:** franja bajo la escena en cualquier maniobra con 2 o más carriles reales. Recomendado relleno en `#f2c200`, posible con contorno claro y no válido atenuado. Si el carril permite varios sentidos se resalta el útil. Sin datos no se muestra.
- **Noche:** con el estilo Noche (o un perfil de color basado en él) la escena usa una paleta azul marino con calles grises y textos claros. Satélite usa la de día.
- **Túnel/puente:** icono, nombre si existe y distancia. La detección es best-effort con `/trace_attributes`; si falla, no bloquea.
- **Giro genérico:** flecha ámbar de izquierda, derecha, recto o cambio de sentido.
- Animación con `framer-motion`; sin animación si `prefers-reduced-motion`.
- Botones de 44 px, estado de cada carril en texto para lectores de pantalla y alto contraste; nunca depender solo del color.

**Ajustes de navegación:**

- Ruta `/settings/navigation/view`; `/settings/navigation` redirige. Misma cabecera y barra lateral de Ajustes.
- **Vista previa** superior: usa el componente real `JunctionView` con una glorieta mockeada. Cambia con el borrador sin guardar y muestra el estado **Guardado** o **Cambios sin guardar**.
- La preview es estática por defecto y tiene **Reproducir/Pausar** para animar la aproximación y el marcador sobre el mapa. Respeta `prefers-reduced-motion` y la opción **Reducir animaciones**; en ese caso oculta la reproducción y lo explica.
- **Modo** con miniaturas: Dividida, Pantalla completa y Desactivada.
- **Posición** como control segmentado con iconos: Automática, Arriba/abajo y Lado a lado, con la descripción de la opción activa.
- **Cuándo mostrarla** con Todas las maniobras, Solo complejas y Solo manual.
- **Antelación** con deslizador de 100 a 1000 m, paso de 50, valor visible y marcas 100/200/400/600/1000.
- **Duración** con Hasta pasar, 3 segundos y 5 segundos.
- Controles dependientes **ocultos**: Desactivada oculta posición, activación, antelación y duración; Pantalla completa oculta posición; Solo manual oculta antelación y lo explica.
- Nota de privacidad, botón ámbar **Guardar ajustes** y **Restaurar valores**. Restaurar deja el borrador en los valores de fábrica y pide guardar; no escribe en la cuenta.
- En móvil, preview arriba y tarjetas apiladas; la navegación de Ajustes sigue siendo desplegable.

**Marcador de posición:**

- Ruta `/settings/navigation/marker`; `/settings/marker` redirige. Presets en `apps/web/src/assets/markers/`: SVG limpio para **flecha** y **peatón**, e imágenes PNG recortadas con fondo transparente a 256 × 256 para los vehículos vistos desde arriba. Autos: **auto** blanco (`car_top`), **camioneta** plateada (`suv_top`), **cupé azul** (`car_blue_coupe`), **deportivo rojo** (`car_red_coupe`) y **SUV azul** (`suv_blue`). Bicicletas: `bike_top` naranja, `bike_basket`, `bike_green` y `bike_black`. Motos: `moto_top` azul, `moto_white`, `scooter_yellow` y `scooter_blue`. **Camión** (`truck_top`): caja blanca con cabina, deflector y tres luces ámbar tomados de la vista superior de la hoja de referencias. **Peatón** (`pedestrian`): pin de ubicación vectorizado con icono de persona en negativo, base ovalada con hueco alrededor de la punta y degradado aqua con brillo sutil. Los vehículos horizontales de las hojas originales se giraron para apuntar hacia arriba; las miniaturas llevan una sombra suave para separarlos del fondo. Además, una imagen personalizada.
- Valores iniciales: `arrow_red`, ancla **centro**, escala **1.0** y rotación **activa**.
- Rejilla de presets de 3 columnas en escritorio y 2 en móvil. Cada miniatura mide **64 × 64** sobre fondo Mercedes y el preset activo usa borde amarillo.
- Preview en vivo con mini-mapa Mercedes, punto de referencia ámbar y el marcador colocado según el ancla. El rumbo se anima de **−30° a +30°**; al desactivar rotación se detiene en 0°. Respeta reducir animaciones.
- El marcador base mide 58 px y crece de **0.5× a 2.0×**.
- Gira con el rumbo mediante `transform: rotate()` y transición CSS de **200 ms**; el ángulo se ajusta al camino más corto. Si la rotación está desactivada, queda fijo.
- Halo de precisión azul alrededor del punto, calculado a partir de la `accuracy` del GPS.
- Modo noche: `drop-shadow` blanco para separar el icono del mapa oscuro.
- **Imagen personalizada:** PNG/WebP, drag & drop, máximo **2 MB**, dimensiones **64–1024 px** y detección de canal alfa. Se avisa sin bloquear si no hay transparencia.
- Compresión cliente a **256 × 256 PNG** manteniendo proporción y fondo transparente. La imagen se muestra sobre cuadros y con una referencia real de **64 × 64** sobre fondo Mercedes.
- Subida al bucket privado `markers` con `upsert: true`; **Eliminar mi imagen** borra Storage, caché y vuelve a `arrow_red`.
- URL firmada de **1 hora** y TanStack Query con `staleTime` de **50 minutos**; el Blob se cachea en IndexedDB y se usa cuando `navigator.onLine === false`.
- **Restaurar flecha clásica** deja `arrow_red`, `center`, `1.0` y rotación activa, sin borrar la imagen guardada.
- El marcador se integra en `/navigate`; el mapa base todavía no pide ubicación.
- Con la app abierta, el PNG funciona sin red; el shell de la app se guarda con el service worker de los mapas offline.
- Botones de 44 px, vista previa con texto alternativo y sin depender solo del color.

**Voz natural:**

- Nuevas pestañas **Voz** en ajustes. Tres voces: **Español (México)**, **Español (España)** y **English (US)**.
- La descarga es **bajo pedido** desde **Ajustes · Voz**, por voz, con tamaño visible (~60 MB medium) y barra de progreso. No se descarga nada al instalar.
- El modelo se guarda en OPFS; los WASM de ONNX y Piper se sirven localmente desde la app. Después de la primera descarga funciona sin red con la app abierta.
- Si la voz Piper no está descargada, se usa la voz del navegador como respaldo.
- Volumen de 0 a 100 % (inicial 90 %) y velocidad de 0.7× a 1.3× (inicial 1.00×).
- Botón **Probar voz** con frase de ejemplo. Usa la voz, el volumen y la velocidad de la pantalla.
- `useNavigationVoice` compone `{prefijo}, {instrucción}`:
  - **Lejano:** 60 s antes, entre 1 y 2 km. “En 1 kilómetro…”. No se da a pie.
  - **Previo:** 20 s antes, entre 60 y 600 m. “En 300 metros…”.
  - **Ahora:** 4 s antes, entre 15 y 120 m.
  - Sin velocidad fiable: 1 km, 300 m y 30 m. Un aviso dado no se repite.
- En inglés se usa `en-US`; en español, la voz española elegida.
- La voz de llegada usa el mismo proveedor y se detiene al silenciar, salir, llegar o desviarse.
- El shell de la app se guarda con el service worker de los mapas offline; los WASM de Piper no se precargan, pero tras la primera descarga quedan en la caché del navegador.
- Botones de 44 px, foco visible, alto contraste y textos de estado; no depender solo del color.

**Mapas sin conexión:**

- Nueva pestaña **Sin conexión** en ajustes. Lista de zonas con nombre, tamaño estimado, versión y estado: **Pendiente**, **Descargando X %**, **Descargada**, **Error** o **Actualizar**.
- La cuota se muestra con una barra: **200 MB** en perfil rápido, **500 MB** en equilibrado y **1 GB** en detallado. Una región no puede superar **500 MB**.
- Botones **Descargar**, **Cancelar**, **Eliminar**, **Reintentar** y **Actualizar**. Las zonas dibujadas por la persona llevan el chip **Tu zona** y se pueden borrar.
- **Seleccionar zona** abre un modal con mapa y un recuadro fijo ámbar que enmarca el área a descargar: la persona mueve y amplía el mapa para encuadrar su zona, con el tamaño estimado actualizándose en vivo, botón **Centrar mapa**, nombre y **Crear y descargar**. El resto del mapa se oscurece para dejar claro qué se descargará; crédito de OpenStreetMap visible.
- Los datos van a **Cache API**; el estilo offline usa `nortia://` para vector, satélite, DEM y glifos. La descarga incluye z6–14 vector, z6–13 satélite, z6–14 relieve y glifos.
- Sin conexión, el mapa cambia solo al estilo offline y muestra el banner **Modo offline activo** con enlace **Gestionar**. Si no hay zonas, el banner invita a descargar.
- Un service worker mínimo guarda el shell para recargar sin internet; no cachea Supabase, Valhalla, Overpass ni `/piper/`.
- Las rutas y la cuenta siguen necesitando conexión; los lugares, las fotos y los recorridos se guardan y sincronizan.
- Botones de 44 px, foco visible, alto contraste y estados con texto además del color.

**Datos sin conexión:**

- Los borradores de lugar guardan solo ids; los blobs de fotos viven en una cola **idb-keyval**. Los borradores antiguos se migran solos.
- Cada foto puede ser **Solo local**: se marca con chip ámbar, no se sube y se puede pasar a **Sincronizar** después.
- El detalle del lugar mezcla fotos del servidor, fotos pendientes y fotos solo locales. Las pendientes muestran **Pendiente** o **Error**; las locales, **Solo local**.
- La barra superior muestra un chip **“N pendientes”** (o **“Sincronizando…”**) y abre un panel con lugares, fotos, tracks, fotos solo locales y **Sincronizar ahora**.
- Si hay fotos pendientes, el panel avisa: **“Si borras la app o los datos del navegador, las fotos pendientes se perderán. Sincronízalas antes.”** También se avisa en el detalle y en Zona de peligro.
- TanStack Query se persiste en IndexedDB; sin red, `staleTime` es infinito. Al volver la conexión, las consultas importantes se refrescan para no mostrar datos viejos.
- Las fotos vistas se cachean como blobs para que el detalle siga completo sin red.
- **Recorridos** separa la lista (`/tracks`) de la grabación (`/tracks/record`). La lista muestra tarjetas con distancia, duración, ascenso, fecha y estado **Pendiente / Sincronizado**.
- La grabación permite pausar, reanudar y detener. La duración activa excluye las pausas. Los indicadores muestran distancia, duración, elevación actual, ascenso y puntos.
- GPS adaptativo: precisión alta al girar y `enableHighAccuracy: false` con `maximumAge: 3000` en rectas para ahorrar batería.
- Al detener se construye el LineString con Turf, se mide la distancia con Turf y se calcula el ascenso con histéresis para no sumar ruido.
- La elevación sale de `coords.altitude`; si el dispositivo no la ofrece, se muestra **Sin datos** y no se inventa un perfil.
- Pantalla encendida: la persona puede activar **Mantener pantalla encendida** (Wake Lock). Si lo desactiva, cambia de app o el sistema duerme la página, la grabación se pausa y se reanuda al volver. Una PWA no puede garantizar GPS con la pantalla apagada.
- `/tracks/:id` muestra el trazado en un mini-mapa Mercedes. Cada segmento se colorea por pendiente: verde llano, ámbar moderado y rojo pronunciado, con leyenda textual. El gráfico de elevación usa Recharts y carga de forma diferida.
- Si no hay red, el track queda **Pendiente** en IndexedDB y se sincroniza al reconectar; luego aparece **Sincronizado**.
- **Exportar GPX** está en el detalle. Genera `<nombre>.gpx` con metadata, `<trk>`, `<trkseg>` y `<trkpt>` con `<ele>` y `<time>`. Los tracks antiguos sin hora por punto usan horas interpoladas.
- **Importar GPX** vive en `/tracks/import`: acepta `.gpx`, drag & drop, parsea con `gpx-parser-builder`, rechaza archivos sin `<trk>` o con más de **100 000 puntos** y muestra un resumen editable antes de guardar.
- El round-trip conserva puntos, altitudes, horas, nombre y modo; la distancia y el ascenso se recalculan con las mismas funciones. La importación offline queda pendiente y se sincroniza después.
- **Lugares casi instantáneos:** los POIs se guardan en una caché espacial de IndexedDB durante 24 h. Al mover el mapa, los marcadores de la zona cacheada aparecen de inmediato y Overpass actualiza en segundo plano; una zona vecina se precarga cuando el mapa queda quieto. Los perfiles siguen mostrando como máximo 50 o 150 marcadores.
- Estados con texto además del color, botones de 44 px, foco visible y mensajes amables.

## 7. Panel de administración

- Vive en `apps/admin` y usa el mismo sistema Nortia: navy, grafito, acero, papel y ámbar.
- **Acceso:** pantalla centrada con marca, selector de idioma, tarjeta de 420 px, campos de correo y contraseña, botón ámbar **Entrar** y enlace **Volver al mapa**. Solo entran cuentas con `profiles.is_admin`; una cuenta normal se desconecta y ve un aviso.
- **Shell:** barra lateral fija de 256 px con la marca, las secciones **Resumen**, **Usuarios**, **Contenido**, **Moderación**, **Tickets**, **Auditoría** y **Errores**, y al pie el perfil, una píldora **Super-admin** o **Admin**, el selector de idioma y **Cerrar sesión**. La sección activa se rellena de ámbar con texto navy. En móvil la barra desaparece y la navegación se abre como tarjeta desde la cabecera.
- **Resumen:** seis tarjetas con icono lineal y cifra grande: usuarios totales, activos en 7 días, lugares, fotos, recorridos y tickets abiertos. En móvil se apilan en una columna.
- **Usuarios:** búsqueda con retardo de 300 ms y tabla paginada con correo, usuario, Premium, rol, alta, último acceso y acciones. En móvil la tabla se sustituye por tarjetas apiladas con los mismos datos. Los interruptores miden 44 px; el de rol solo aparece para el super-admin y nunca sobre su propia cuenta ni sobre otro super-admin.
- **Contenido:** pestañas **Legal**, **Avisos**, **Versiones**, **Regiones** y **Categorías**. Tablas con estado, acciones y formularios en diálogo. Legal y Versiones usan un editor Markdown con pestañas **Escribir / Vista previa**. Publicar una versión avisa a todas las cuentas; activar un documento legal desactiva el anterior del mismo tipo.
- **Moderación:** pestañas **Fotos** y **Reportes**. Las fotos pendientes o reportadas muestran una miniatura firmada, lugar, fecha, visibilidad, reportes abiertos y acciones **Aprobar**, **Rechazar** y **Ocultar**. Los reportes muestran motivo, detalle y reportante, con acciones para resolver y rechazar la foto o descartar el reporte.
- **Tickets:** bandeja con filtros por estado y búsqueda; detalle con asignación, cambio de estado y respuesta interna `admin_notes`. Guardar una respuesta pasa el ticket a **En curso**.
- **Baneo:** el super-admin y los admins pueden banear solo cuentas normales, con motivo y duración de 24 h, 7 días, 30 días o permanente. La cuenta baneada muestra una píldora roja y pierde el acceso; desbanear la reactiva.
- **Detalle:** diálogo con identidad, píldoras de rol, Premium y baneo, fechas y cuatro conteos (lugares, fotos, recorridos, tickets abiertos). El borrado pide confirmación y explica que se eliminarán perfil, lugares, fotos, recorridos y sesiones.
- **Auditoría:** tabla paginada de `admin_audit_log` con filtros por acción, entidad y rango de fechas. Los detalles JSON se muestran truncados en una caja monoespaciada.
- **Errores:** fallos agrupados con app, versión, pantalla, veces y fechas; traza desplegable, filtros por app y versión, **Marcar resuelto** y **Reabrir**. Un error resuelto que vuelve a ocurrir se reabre solo.
- **Pantalla de recuperación:** si algo falla al dibujar, tarjeta centrada con mensaje claro, **Reintentar** y **Volver al mapa**. Nunca queda la pantalla en blanco.
- **Estados:** carga con texto e icono giratorio, vacío con explicación y error con botón **Reintentar**. Las acciones exitosas usan un aviso verde con texto; los fallos, un aviso rojo. Nunca se depende solo del color.
- **Límites de rol:** el admin normal gestiona Premium y borra cuentas que no sean administradoras; el super-admin también promueve y degrada administradores. Nadie puede cambiarse el rol a sí mismo, modificar a otro super-admin ni asignar `super_admin` desde el panel.

## 8. Soporte

- **Formulario `/support`:** enlace para volver al mapa, título con icono de salvavidas, asunto, categoría (Error, Sugerencia, Cuenta, Mapa u Otro), mensaje de hasta 2000 caracteres con contador y adjunto opcional. La zona de adjunto es una tarjeta punteada con icono; al elegir un archivo muestra nombre y tamaño y permite quitarlo. Botón ámbar **Enviar ticket**.
- **Éxito:** tarjeta centrada con icono verde, título **Ticket enviado**, número `#000123`, enlaces **Ver mis tickets** y **Crear otro ticket**.
- **Mis tickets `/support/tickets`:** lista de tarjetas con número monoespaciado ámbar, asunto, categoría, fecha, píldora de estado y descripción. La respuesta del equipo aparece en una caja con borde acero y etiqueta **Respuesta del equipo**. Los adjuntos se muestran con clip y enlace firmado.
- **Estados:** Abierto en ámbar, En curso en azul, Resuelto en verde, Cerrado y Esperando información en gris. Siempre con texto además de color.
- **Notificación:** al resolver o cerrar el ticket se crea un aviso de tipo `support` que enlaza a `/support/tickets?ticket=...`; la fila del ticket se resalta al abrirla.
- **Admin:** el detalle muestra el número, la descripción, el adjunto, la asignación, el estado y el campo **Respuesta al usuario**, que es la respuesta visible en Mis tickets.
- Los adjuntos viven en el bucket privado `_support`, con máximo 10 MB y tipos JPEG, PNG, WebP, PDF y texto. El dueño y el admin pueden leerlos; ninguna otra cuenta.

## 9. PWA e instalación

- **Icono:** logotipo definitivo de Nortia en cuadrado navy redondeado: monograma **N** facetado en oro, ruta luminosa cian, retícula topográfica y wordmark **NORTIA**. Versiones normales 192/512/1024 con esquinas transparentes, maskable 512/1024 con fondo navy a sangre y zona segura, Apple touch icon 180 y favicon SVG/PNG incrustando el logotipo. La misma marca aparece en acceso, onboarding, carga, ajustes, panel de administración y tarjeta de instalación.
- **Manifest:** nombre **Nortia · Mapas y navegación**, nombre corto **Nortia**, `start_url` `/map`, `display` standalone, fondo y tema navy, accesos directos a Mapa y Soporte.
- **Acerca de · Instalar aplicación:** tarjeta con icono de 64 px, título, descripción y botón ámbar **Instalar Nortia** cuando `beforeinstallprompt` está disponible.
- **Estado instalado:** tarjeta verde con check y texto **Nortia está instalada**; no se ofrece instalar de nuevo.
- **iPhone/iPad:** en lugar del botón, tres pasos numerados con el icono Compartir y la instrucción **Añadir a pantalla de inicio**.
- **Navegadores sin prompt:** texto que indica abrir el menú del navegador y buscar **Instalar aplicación** o **Añadir a pantalla de inicio**.
- **Service worker:** precache Workbox del shell, fallback SPA y conservación de push y notificaciones. En desarrollo solo se registra con `?sw=1`.
- **Actualizaciones:** `autoUpdate`; los recursos antiguos se limpian y la app toma el control al activarse.

## 10. Accesibilidad

- Contraste mínimo AA: 4.5:1 para texto normal y 3:1 para texto grande.
- Foco visible siempre: anillo de 2 px #9cc4ff y separación de 2 px.
- No depender solo del color: añadir icono o texto a estados y errores.
- Modo de alto contraste: texto #ffffff, bordes #ffffff, texto secundario #d7dde2.
- Texto más grande: aumentar body a 18 px y title a 28 px, sin romper el diseño.
- Respetar prefers-reduced-motion; en gama baja, desactivar animaciones.
- Mensajes amables: explicar qué pasó y qué puede hacer la persona; nunca mostrar códigos técnicos.

## 11. Movimiento

- Cambios de estado: 150 ms ease-out.
- Paneles y hojas: 250 ms ease-out.
- Sin rebotes, sin giros, sin destellos.
- En gama media o baja: solo fundidos de opacidad; en gama baja, sin animación.

## 12. Sí y no

Sí: fondos profundos, un acento amarillo, texto grande, bordes finos, iconos con etiqueta, espacio en blanco.
No: degradados llamativos, neón, sombras de color, más de dos acentos, iconos sin texto, letra pequeña, amarillo como fondo extenso.

## 13. Implementación

- Los valores viven en tokens CSS con prefijo `--nortia-`.
- Tailwind expone clases semánticas: `bg-map-primary`, `bg-map-surface`, `text-map-text`, `text-mercedes-accent`, `border-map-border`, `ring-focus`.
- Ningún componente escribe un hex directamente; siempre usa un token.
- Este documento es la fuente de verdad visual de Nortia.
