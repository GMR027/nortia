# Motor 3D de la vista de maniobra (nivel de detalle InfraWorks)

Rama: `feat/maneuver-3d-engine` (creada después de guardar los cambios
anteriores en `main`, commit `dd9ab2c`). Commits del motor: `6bd1408`
(versión inicial), `c713e2f` (primer pulido), `d378c5f` (relieve real, capas
adicionales y acabado diurno) y el commit de integración a la app.

**Estado:** **integrado en `JunctionView`**, condicionado a
`useImmersive3D().enabled` (preferencia **Mapa 3D inmersivo** + WebGL +
perfil de rendimiento alto). Si el interruptor está apagado, o si el equipo no
cumple la condición, se usa el motor 2D actual sin cambios. Si el motor 3D
falla (sin red/caché, timeout o WebGL), `JunctionView` cae automáticamente al
motor 2D de siempre y, si este también falla, a `JunctionScene`.

## Cómo ver las muestras

```bash
pnpm --filter @nortia/web dev
# abrir http://localhost:5173/dev/maneuver3d.html
# tema azul oscuro anterior: http://localhost:5173/dev/maneuver3d.html?theme=diorama
```

Las capturas de la última corrida están en `design/maneuver3d-samples/`:

- `giro-derecha-la-paz.png`: giro real con vialidad, edificios, cruces
  peatonales, flechas de carril, arbolado de alineación y relieve DEM real
  (Mapzen Terrain Tiles) alrededor de Antonio Navarro × Félix Ortega, La Paz.
- `glorieta.png`: glorieta de cuatro brazos con isla y parques arbolados,
  edificios con ventanas y cubiertas, estanque, terreno ondulado y tráfico.
- `puente.png`: intercambio vial con viaducto principal sobre río y valle,
  tres ramales elevados con pilas, ferrocarril, estanque, arbolado, edificios
  y cámara en perspectiva con cielo procedural.
- `glorieta-diorama.png`: la misma glorieta con el tema oscuro `diorama`.
- `integracion-giro.png` e `integracion-puente.png`: capturas reales de
  `JunctionView` con el motor 3D activado (cabecera, barra de progreso y
  insignia 3D incluidas).

## Integración en la app

- `JunctionView.tsx` consulta `useImmersive3D().enabled` y llama a
  `useManeuver3DCapture`; solo si hay captura 3D se muestra
  `Maneuver3DScene`: imagen PNG, insignia visible `3D · © OSM · Mapzen`
  (atribución completa en `title`/`aria-label`) y marcador del vehículo
  superpuesto en SVG. En cualquier otro caso se ejecuta el flujo 2D de siempre
  (`useManeuverMapCapture` + `ManeuverScene`).
- La maqueta de Ajustes (`preview`) mantiene el motor 2D porque su geometría
  de muestra no sigue calles reales.
- `maneuver3dEngine.ts` carga Three.js, el renderer, las teselas y el terreno
  **bajo demanda** (chunks separados: `renderer` ~605 KB, `vectorTiles`
  ~16 KB, `terrain` ~4 KB), con timeout de 6.5 s, DPR máximo 2, límite de
  1600 px por lado y cachés en memoria (4 capturas y 48 teselas). La clave de
  captura incluye maniobra, estado online/offline y tamaño del recuadro.
- **Caché offline**: `offline/tileReader.ts` lee las teselas vectoriales y DEM
  ya descargadas por Nortia desde Cache API (`nortia://vector`,
  `nortia://dem`), respetando el usuario activo del protocolo offline. El
  motor intenta zoom 14 y cae a 13 y 12 si la región se descargó con menos
  zoom; si no hay teselas ni red, devuelve `null` y se usa el motor 2D.
- El estado online/offline forma parte de la clave: al recuperar conexión o
  perderla se regenera la lámina con la fuente correspondiente.
- **Limpieza de picos del DEM**: los DEM abiertos traen valores atípicos
  aislados que el muestreo bilineal convierte en conos o picos que atraviesan
  vialidades. `softenTerrainPeaks` aplica una apertura morfológica (disco de
  ~30 m) al campo de altura local y recorta solo el exceso positivo (1.2 m),
  conservando laderas, valles, ríos y colinas anchas. Probado con picos
  sintéticos de +35 m y con una escena real de La Paz.
- **Encuadre de maniobras largas**: en carriles/rampas reales el final de la
  maniobra (`endDistance`) puede quedar cientos de metros después de la
  acción. Antes la ventana incluía todo ese tramo y la cámara se alejaba
  demasiado (rutas casi invisibles). Ahora giros y carriles encuadran
  `acción ± ventana` (≈104 m visibles); glorietas, puentes y túneles conservan
  su tramo completo. Probado con una maniobra de carriles de 300→600 m: la
  ruta ocupa ~60 % del alto del cuadro y el marcador sigue sobre ella.
- **Estabilidad del perfil automático**: `usePerformanceProfile` medía FPS por
  cada componente nuevo; al montar `JunctionView` esa medición coincidía con
  la captura 3D, bajaba el perfil y desactivaba `useImmersive3D().enabled`
  (la vista pasaba de 3D a 2D). Ahora la medición es compartida por toda la
  app, espera 900 ms de calentamiento y toma la mejor de tres muestras cortas
  (`profileForFps`), de modo que un pico de carga no cambia el perfil.
- **Marcador del vehículo en 3D**: el renderer proyecta la ruta visible a la
  cámara (hasta ~280 puntos normalizados con su distancia absoluta) y los
  guarda en la captura. `Maneuver3DScene` interpola la posición y el rumbo del
  vehículo según `vehicleDistanceAlong` y dibuja el mismo marcador (halo blanco
  + flecha roja) sobre la lámina 3D; se mueve con el GPS sin volver a
  renderizar la escena.
- `capturePlan.ts` concentra la lógica pura (clave, parseo de coordenadas de
  tesela, límites de tamaño/DPR, opciones, ubicación del vehículo sobre la
  ruta proyectada y selección de renderer) con pruebas unitarias.
- Banco de pruebas de integración:
  `http://localhost:5173/dev/junction3d.html?scene=turn|bridge|roundabout&immersive=1&perf=detailed`.
  Con `immersive=0` o `perf=fast` se puede comprobar que se mantiene el motor
  2D; con `vehicle=15`, `vehicle=45`, etc. se prueba el marcador del vehículo
  sobre la ruta 3D.

La lámina 3D se regenera al cambiar de maniobra, tamaño o conectividad; el
marcador del vehículo y la barra de progreso se actualizan en vivo sin
regenerar la escena.

## Fuentes de datos

El catálogo completo con licencias, URLs y siguientes pasos está en
`design/MANEUVER3D_SOURCES.md`. Resumen de lo integrado en esta iteración:

1. **OpenFreeMap / OpenMapTiles** (z14, Planet): además de vialidad, edificios
   y usos de suelo, ahora se leen `landcover`, `water`, `waterway`,
   `building.colour`/`hide_3d`, `transportation.surface`, `subclass`
   (ferrocarril, caminos), `oneway`, `layer`, `ramp` y `brunnel`.
2. **Mapzen Terrain Tiles en AWS Open Data** (DEM Terrarium PNG, z14):
   descarga y une las teselas necesarias, decodifica elevaciones y las
   convierte en un campo de altura local orientado a la ruta.
3. **Texturas procedurales** (canvas, deterministas) para terreno, asfalto,
   concreto, muros, techos, agua y cielo con nubes. Se pueden sustituir por un
   asset pack CC0 (Poly Haven / ambientCG) sin cambiar el renderer.

Fuentes recomendadas (documentadas, aún no integradas): edificios de Overture
Maps / Microsoft GlobalMLBuildingFootprints / Google Open Buildings para
zonas con OSM escaso, etiquetas crudas de OSM vía Overpass, Copernicus DEM
GLO-30 / INEGI CEM, ortofotos opcionales con licencia (INEGI, Esri,
Sentinel-2 cloudless) y activos 3D/PBR CC0.

## Qué hace el motor

1. `projection.ts`: proyecta la ruta a metros locales con la aproximación
   hacia arriba y recorta la ventana visible alrededor de la acción.
2. `vectorTiles.ts`: descarga teselas de OpenFreeMap y decodifica vialidad,
   edificios, cobertura, usos de suelo, agua, arroyos y metadatos de puentes,
   rampas, superficies y ferrocarril. La fuente es inyectable para usar después
   la caché offline `nortia://vector`.
3. `terrain.ts`: descarga/une teselas Terrarium de Mapzen, decodifica el DEM,
   muestrea bilinealmente y construye mallas sintéticas o planas de respaldo.
   El fetcher y el decoder son inyectables para pruebas y caché offline.
4. `scene.ts`: prepara la escena: ruta suavizada y densificada, vialidad
   recortada y densificada, edificios, áreas, cauces, campo de altura local,
   excavación de riberas, encuadre y opciones de tema/cámara.
5. `geometry.ts`: mallas 3D: cintas drapeadas con UV métricos, polígonos
   triangulados, extrusiones, cuerdas discontinuas, líneas continuas, cajas
   orientadas y detección punto-en-polígono.
6. `textures.ts`: texturas procedurales y textura de cielo.
7. `renderer.ts`: escena Three.js con dos temas:
   - `infra` (por defecto): día realista, sol con sombras, cielo procedural,
     niebla, cámara en perspectiva para puentes/intercambios y ortográfica
     para giros/glorietas.
   - `diorama`: tema azul oscuro anterior, con los mismos detalles 3D.
   Devuelve una imagen PNG y libera el contexto WebGL; no deja un mapa oculto
   ni un segundo contexto vivo.

### Detalles visuales añadidos en esta iteración

- **Terreno real**: malla con relieve, color por cobertura (`wood`, `grass`,
  `scrub`, `sand`, `rock`, `wetland`, `farmland`), uso de suelo (residencial,
  comercial, industrial, campus, cementerio, pistas), pendiente y proximidad
  urbana; textura de pasto repetida; horizonte con plano base y niebla.
- **Agua**: polígonos de agua y cauces como espejos con brillo; el terreno se
  excava alrededor del polígono para que la malla nunca tape el agua; el nivel
  de agua se calcula por área.
- **Vialidad**: banquetas laterales (no cubren la calzada), guarnición,
  asfalto con textura, asfalto vs. superficie no pavimentada, ferrocarril con
  balasto, traviesas y rieles, caminos y veredas.
- **Marcas viales**: líneas de borde, doble raya amarilla central, carriles
  discontinuos, cruces peatonales de cebra, líneas de alto y flechas de
  carril; todas siguen la altura real de la calzada en cada vértice.
- **Puentes y ramales**: perfil de rampa suavizado, tablero con canto de
  concreto, barreras, barandal metálico con postes, pilas con cabezal, dos
  columnas y zapatas; pórtico de señalización verde/blanco en el puente de la
  ruta.
- **Edificios**: zócalo perimetral, muros con textura y degradado de contacto,
  ventanas en rejilla con algunas encendidas, peto, segundo nivel retranqueado,
  equipos de azotea (HVAC/tinacos) y cubiertas inclinadas en casas pequeñas;
  se usa `colour` de OSM si existe.
- **Vegetación**: árboles instanciados de dos copas, coníferas y arbustos;
  muestreo aleatorio determinista con agrupamiento por ruido; arbolado de
  alineación en vialidades urbanas.
- **Vehículos y mobiliario**: coches low-poly con carrocería, cabina, vidrios
  y ruedas en calles y tablero; farolas con brazo y luminaria en escenas en
  perspectiva.
- **Ruta ámbar**: cinta drapeada, flecha, resplandor en tres capas y material
  con emisión suave en tema diurno.

## Pruebas y rendimiento

- Unitarias: `geometry.test.ts`, `projection.test.ts`, `scene.test.ts`,
  `terrain.test.ts`, `vectorTiles.test.ts` (con tesela real completa de La Paz
  como fixture).
- `pnpm --filter @nortia/web test`: **228 pruebas en 47 archivos**, todas pasan.
- `pnpm --filter @nortia/web typecheck` y `pnpm --filter @nortia/web build`:
  pasan. El motor no entra al bundle principal mientras no se importe desde la
  app.
- Muestra en Chromium headless con WebGL por software (SwiftShader) a
  640 × 640 y DPR 2:

| Escena | Triángulos | Preparación | Render + PNG |
| --- | ---: | ---: | ---: |
| Giro real La Paz (DEM real, 1 tesela) | ~49.8 k | ~4 ms | ~1.21 s |
| Glorieta sintética | ~68.9 k | ~2 ms | ~0.83 s |
| Intercambio / puente sintético | ~128.7 k | ~7 ms | ~1.01 s |

En GPU real el render debería ser una fracción de esos tiempos; el costo
principal en software son las sombras y las ~130 k caras del intercambio.

## Verificación de la integración

- Con `immersive=1` y perfil `detailed` se muestra `data-renderer="3d"` y la
  imagen 3D en giro real, puente e intercambio; con `immersive=0` o perfil
  `fast` se mantiene `data-renderer="map"` (motor 2D actual).
- Con perfil `auto`, hardware de gama alta y un pico de bloqueo de 700 ms
  durante el arranque, la vista se queda en 3D con perfil `high` (antes el
  perfil bajaba y pasaba a 2D).
- El marcador del vehículo aparece sobre la ruta 3D y avanza con
  `vehicleDistanceAlong` (probado en `0`, `15`, `30`, `45` y `80` m; en la
  salida gira ~92° siguiendo la curva).
- En modo offline con teselas vectoriales y DEM en Cache API se generó la
  lámina 3D sin peticiones externas (`renderer="3d"`, `online=false`).
- Con la red externa bloqueada, el 3D falló y `JunctionView` cayó al motor 2D
  (`data-renderer="map"`) en ~1.4 s, sin quedarse cargando.
- `pnpm --filter @nortia/web build`: pasa; Three.js queda en un chunk aparte
  (`renderer-*.js` ~605 KB) que solo se carga al activar el 3D.

## Relieve del mapa principal (corrección de picos)

Los picos y hoyos del mapa principal venían de `sanitizeTerrariumDemTile`
(`features/map/terrainTiles.ts`): al ajustar teselas DEM con mar/batimetría
negativa, las decodificaba y recodificaba pasando por canvas. En equipos con
gestión de color activa, ese viaje podía alterar un byte RGB y Terrarium lo
interpretaba como cientos de metros de elevación (picos y fosas).

Ahora:

- `lib/png.ts` decodifica y codifica PNG RGB/RGBA de 8 bits en memoria
  (`DecompressionStream`/`CompressionStream`) sin canvas ni pérdida de bytes.
- Las teselas limpias se devuelven tal cual; las modificadas se recodifican a
  PNG sin pérdida.
- `sanitizeTerrariumPixels` sigue poniendo el mar a nivel 0 y además recorta
  picos positivos anómalos (>8 m sobre la mediana de sus vecinos, dos pasadas)
  sin erosionar la costa.
- El motor 3D (`maneuver3d/terrain.ts`) usa el mismo decodificador PNG sin
  canvas para leer el DEM.

## Hallazgos y siguientes pasos

- El lenguaje visual ya no es solo un diorama oscuro: el tema `infra` tiene
  relieve, vegetación, edificación con fachadas, puentes con pilas y barandales,
  agua, cruces peatonales, flechas y ambiente diurno, mucho más cerca de
  InfraWorks. El tema `diorama` conserva el estilo anterior.
- La muestra real de La Paz sigue siendo más sobria que las fixtures porque
  OSM tiene pocos edificios en esa zona. La siguiente mejora con mayor
  impacto es integrar edificios de Overture Maps / Microsoft ML / Google Open
  Buildings mediante un pipeline offline, y después etiquetas crudas de OSM
  (techos, colores, carriles) y un asset pack CC0.
- El relieve Mapzen es contexto visual: su atribución incluye ETOPO1, que no
  debe usarse para navegación. Para producción conviene un DEM autorizado
  (INEGI CEM en México o Copernicus GLO-30).
- Pendientes recomendados: probar en GPU real y móvil de gama alta, medir
  tiempo de generación con red móvil y, si se requiere atribución completa
  clicable, enlazar la insignia `3D · © OSM · Mapzen` con la pantalla de
  créditos.
