# Fuentes de datos y activos para el motor 3D de maniobra

Fecha de revisión: 15 de diciembre de 2026. Este documento complementa
`design/MANEUVER3D.md` y separa lo que **ya está integrado en el motor** de
las fuentes recomendadas para las siguientes iteraciones. El criterio es
mantener el motor offline-first, con fuentes abiertas o con licencia clara y
atribución visible.

## 1. Fuentes ya integradas

| Fuente | Qué aporta | Dónde se usa | Licencia / atribución |
| --- | --- | --- | --- |
| **OpenFreeMap / Planet build** (`tiles.openfreemap.org/planet`) | Teselas vectoriales OpenMapTiles z14 de OSM: `transportation`, `building`, `landcover`, `landuse`, `park`, `water`, `waterway` | `vectorTiles.ts`: vialidad, puentes/ramales (`brunnel`, `layer`, `ramp`), superficies, sentidos, ferrocarril/caminos (`subclass`), edificios (`render_height`, `render_min_height`, `colour`, `hide_3d`), cobertura vegetal, agua y arroyos | Datos OSM © colaboradores de OpenStreetMap (ODbL). Esquema OpenMapTiles (CC-BY). Alojamiento OpenFreeMap (atribución requerida). |
| **Mapzen Terrain Tiles en AWS Open Data** (`elevation-tiles-prod`, formato Terrarium PNG) | DEM global en teselas PNG RGB; a z14 en La Paz da ~8–9 m/píxel. Se decodifica con `elevación = R·256 + G + B/256 − 32768` | `terrain.ts`: descarga, unión de teselas, muestreo bilineal; `scene.ts`: campo de altura local, excavación de cauces, encuadre y nivel de agua | Atribución obligatoria de Mapzen/Tilezen y de las fuentes agregadas (USGS 3DEP, GMTED2010 y SRTM; ETOPO1/NOAA; Copernicus EU-DEM; **INEGI, Relieve Continental 2016 (México)**; ArcticDEM; Australia, Austria, Canadá, Nueva Zelanda, Noruega, Reino Unido). Ver bloque de atribución al final. |
| **Texturas procedurales** (`textures.ts`) | Ruido determinista para terreno, asfalto, concreto, muros, techos, agua y cielo con nubes; sin binarios externos ni peticiones de red | `renderer.ts`: materiales PBR, cielo y horizonte | Obra propia del proyecto; sustituible por un asset pack CC0 (ver sección 2.6). |

Detalle de lo que el motor ya dibuja con estas fuentes:

- **Terreno real**: malla continua con relieve, color por cobertura/uso de
  suelo, pendiente y proximidad urbana; el agua excava una ribera para no ser
  tapada por la malla; las vialidades, la ruta y las marcas viales se drapean
  sobre el terreno.
- **Vialidad**: asfalto/no pavimentado, banquetas en dos tiras laterales,
  guarnición, líneas de borde, doble raya amarilla, carriles discontinuos,
  cruces peatonales de cebra, líneas de alto y flechas de carril.
- **Estructuras**: tableros elevados con barreras, barandal metálico, postes,
  pilas con cabezal, columnas y zapatas; puente de la ruta con perfil de
  rampa, pórtico de señalización y ruta ámbar con resplandor.
- **Edificios**: zócalo, muros con textura, ventanas con rejilla y algunas
  encendidas, peto perimetral, segundo nivel retranqueado, equipos de azotea,
  cubiertas inclinadas en casas pequeñas y color OSM cuando existe.
- **Paisaje**: árboles y arbustos instanciados (frondosas de dos copas,
  coníferas, arbolado de alineación), vehículos, alumbrado y agua (ríos,
  estanques y polígonos de agua).
- **Ambiente**: tema `infra` diurno con cielo procedural, niebla, sol con
  sombras, cámara en perspectiva para puentes/intercambios y cámara
  ortográfica para giros/glorietas. Se conserva el tema `diorama` azul oscuro.

## 2. Fuentes recomendadas para las siguientes iteraciones

### 2.1. Edificios fuera de OSM (prioridad alta para zonas con OSM escaso)

En La Paz (BCS) la tesela real solo trae 4 edificios; por eso la muestra real
se ve más vacía que las fixtures. Estas fuentes rellenan huellas y alturas:

| Fuente | Qué aporta | Licencia | Cómo integrarla |
| --- | --- | --- | --- |
| **Overture Maps – Buildings** (releases GeoParquet en S3/Azure; `theme=buildings/type=building` y `building_part`) | Conflaciona OSM + Esri Community Maps + Microsoft ML + Google Open Buildings; incluye altura y algunos atributos 3D de OSM (`roof_shape`, etc.) | Buildings: ODbL (por herencia de OSM); otras capas de Overture: CDLA Permissive 2.0 / Apache 2.0 según origen | Pipeline offline con `overturemaps-py` o DuckDB sobre STAC de Overture para el bbox de la ruta → recorte GeoJSON/PMTiles propio en la caché de Nortia. No es viable pedir GeoParquet completo al navegador. |
| **Microsoft GlobalMLBuildingFootprints** (Azure Blob, `dataset-links.csv`) | ~1.4 mil millones de huellas derivadas de imágenes Bing/Maxar/Airbus; subconjunto con altura estimada; buena cobertura en México y Sudamérica | CDLA Permissive 2.0 | Descarga por tesela/país en pipeline offline, filtrado por confianza y recorte al corredor; ingerir como `VectorBuilding` con `colour: null`. |
| **Google Open Buildings v3** | ~1.8 mil millones de huellas en África, Asia y Latinoamérica (incluye México); sin alturas | CC BY 4.0 **o** ODbL v1.0 (a elección) | Igual que el anterior: ingesta offline por celda S2, filtrar por umbral de confianza (80–90 % precisión) y usar altura por defecto o combinarla con Overture/Microsoft. |

**Impacto esperado:** alto. Llena manzanas completas en la muestra real y da
variedad de huellas para el pipeline de techos, ventanas y azoteas que ya
existe.

### 2.2. Etiquetas crudas de OSM (prioridad media-alta, enriquecimiento)

La tesela vectorial resume OSM y pierde matices. La API de OSM
(`api.openstreetmap.org/api/0.6/map?bbox=…`, ODbL) o Overpass permiten leer
para un rectángulo pequeño alrededor de la maniobra:

- `building:colour`, `roof:shape`, `roof:colour`, `building:levels`, `height`,
  `min_height`, `building:part`;
- `lanes`, `turn:lanes`, `maxspeed`, `surface`, `sidewalk`, `cycleway`;
- `barrier=guard_rail`, `natural=tree`, `highway=street_lamp`,
  `man_made=bridge`, `bridge:structure`.

**Cómo integrarla:** consulta opcional con bbox ajustado (~250 × 250 m),
timeout corto y caché por zona; si falla o tarda, el motor sigue con la
tesela vectorial. Overpass tiene límites de tasa y no es apto para tiempo
real sin caché.

### 2.3. Imágenes aéreas / ortofotos (opcional, con licencia)

Drapear una ortofoto sobre el terreno es lo que más acerca el resultado a
InfraWorks, pero choca con el requisito offline-first y con licencias:

| Fuente | Resolución / acceso | Licencia y consideraciones |
| --- | --- | --- |
| **Esri World Imagery** (`server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}`) | Global, alta resolución (hasta ~30–60 cm en ciudades) | Acceso online con atribución a Esri y sus proveedores; los términos de ArcGIS limitan el almacenamiento en caché/offline y el uso comercial. Requiere acuerdo o suscripción para producción. |
| **Sentinel-2 cloudless (EOX)** | Global, 10 m, WMTS/WMS | CC BY-NC-SA 4.0 para uso no comercial; licencia comercial disponible. Buena para contexto regional, insuficiente para detalle de maniobra. |
| **INEGI – Ortoimágenes (México)** | Cobertura nacional, escalas 1:10 000 / 1:20 000 vía WMS y descargas | Revisar términos de uso libre de INEGI; muy relevante para La Paz BCS y el resto de México. Se puede pre-coser por corredor y guardar en caché local. |
| **OpenAerialMap** | Imágenes abiertas con licencias variables (CC-BY, etc.) | Cobertura desigual; revisar licencia por imagen. |

**Recomendación:** añadir un `imageryProvider` opcional (inyectable, como el
fetcher de teselas) con atribución en pantalla y opt-in explícito; no usarlo
por defecto. Mientras no haya licencia clara, el terreno coloreado por
cobertura + texturas procedurales es la opción segura.

### 2.4. Elevación de mayor fidelidad (prioridad media)

- **Copernicus DEM GLO-30** (ESA, 30 m, licencia abierta, COG en AWS Open Data)
  y **GEM-15** (15 m): más consistentes que un mosaico agregado; integrar en
  pipeline offline (leer COG por ventana y exportar un DEM ligero por escena).
- **INEGI – Continuo de Elevaciones Mexicano (CEM)**: para México puede ser
  la referencia autorizada; validar términos y resolución antes de usarlo.
- **Mapzen Terrain Tiles** ya integrado sirve bien para el PoC, pero su
  atribución incluye ETOPO1, que indica explícitamente “not to be used for
  navigation”. Para la app de navegación, el relieve debe ser contexto visual
  y no una fuente de altimetría certificada.

### 2.5. Teselas vectoriales propias y offline (prioridad media)

- **Protomaps / PMTiles** o un extracto de **Shortbread Tiles** autohospedado
  (ODbL) eliminan la dependencia de red de OpenFreeMap y permiten incluir
  capas adicionales propias (edificios Overture, árboles, etc.) en un solo
  paquete offline. El motor ya acepta `tileTemplate` y `fetcher` inyectables
  para conectar `nortia://vector`.

### 2.6. Activos 3D y texturas PBR CC0 (prioridad media)

| Fuente | Licencia | Uso propuesto |
| --- | --- | --- |
| **Poly Haven** (`polyhaven.com`) | CC0 | HDRIs de cielo (`kloofendal_48d_partly_cloudy_puresky`, etc.), texturas PBR de asfalto/pasto/concreto/teja y modelos de árboles, farolas y señalización. Sustituir las texturas procedurales de `textures.ts` por un asset pack empaquetado (KTX2/WebP) y HDRIs equirectangulares para el cielo. |
| **ambientCG** (`ambientcg.com`) | CC0 | Materiales PBR adicionales (asfalto, grava, concreto, ladrillo) y decales. |
| **Quaternius / Kenney** | CC0 | Modelos low-poly de árboles, vehículos, conos, barreras y mobiliario si se quiere un acabado más estilizado con menos triángulos. |

Los assets deben empaquetarse pequeños y comprimidos; no descargarse en
tiempo de ejecución para no romper el modo offline.

## 3. Orden sugerido de implementación

1. **Pipeline offline de edificios Overture** (o Microsoft ML si se prefiere
   una fuente con licencia permisiva) por corredor de ruta, con caché
   `nortia://vector`. Es el mayor salto visual en datos reales.
2. **Enriquecimiento OSM opcional** (Overpass/API) para techos, colores,
   carriles y mobiliario, con timeout y caché.
3. **Paquete de assets CC0** (Poly Haven/ambientCG): texturas PBR + HDRI de
   cielo + modelos GLB ligeros de árboles/vehículos/farolas.
4. **DEM autorizado** (INEGI CEM en México / Copernicus GLO-30 global) en
   lugar del mosaico Mapzen para producción.
5. **Ortofoto opcional** solo cuando exista licencia compatible (INEGI o
   acuerdo Esri); mantener el modo procedural como predeterminado.

## 4. Atribuciones para la interfaz

Texto base sugerido para “Acerca de” o pie de la vista 3D:

> © OpenStreetMap contributors (ODbL). Teselas vectoriales: OpenFreeMap /
> OpenMapTiles. Relieve: Mapzen Terrain Tiles (Amazon Open Data), con datos
> de USGS 3DEP/GMTED2010/SRTM, ETOPO1 (NOAA), Copernicus EU-DEM, INEGI
> Relieve Continental 2016 (México) y otros proveedores listados en
> tilezen/joerd. El relieve es solo contexto visual y no debe usarse para
> navegación.

Si se activa la ortofoto opcional, añadir la atribución específica del
proveedor elegido (p. ej., Esri, Maxar, Earthstar Geographics y la comunidad
de usuarios SIG, o “EOxCloudless by EOX IT Services GmbH – Contains modified
Copernicus Sentinel data”, o “Fuente: INEGI”).
