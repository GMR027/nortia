# Motor 3D de la vista de maniobra (PoC aislado, nivel de detalle InfraWorks)

Rama: `feat/maneuver-3d-engine` (creada después de guardar los cambios
anteriores en `main`, commit `dd9ab2c`). Commits del motor: `6bd1408`
(versión inicial), `c713e2f` (primer pulido) y el commit de esta iteración
(relieve real, capas adicionales y acabado diurno realista).

**Estado:** motor y banco de pruebas siguen **aislados**. No están conectados
a `JunctionView`, `ManeuverScene` ni `ManeuverMapEngine`, así que la vista de
maniobra actual no cambia. La integración queda pendiente de revisar las
muestras y solo se activaría con **Mapa 3D inmersivo** encendido
(`useImmersive3D().enabled`).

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
- `pnpm --filter @nortia/web test`: **211 pruebas en 44 archivos**, todas pasan.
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

## Hallazgos para decidir la integración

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
- Falta definir en la integración: lectura de teselas desde la caché offline
  (`nortia://vector`), tiempo máximo de espera y caída a solo-ruta o al motor
  2D actual, caché de DEM e imágenes por escena/tamaño, DPR máximo en móvil,
  atribución visible en la UI y prueba en GPU real.
