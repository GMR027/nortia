# Motor 3D de la vista de maniobra (PoC aislado)

Rama: `feat/maneuver-3d-engine` (creada después de guardar los cambios
anteriores en `main`, commit `dd9ab2c`).

**Estado:** motor y banco de pruebas aislados. No está conectado a
`JunctionView`, `ManeuverScene` ni `ManeuverMapEngine`, así que la vista de
maniobra actual no cambia. La integración queda pendiente de revisar las
muestras y decidir si vale la pena, y solo se activaría con **Mapa 3D
inmersivo** encendido (`useImmersive3D().enabled`).

## Cómo ver las muestras

```bash
pnpm --filter @nortia/web dev
# abrir http://localhost:5173/dev/maneuver3d.html
```

Las capturas de la última corrida están en `design/maneuver3d-samples/`:

- `giro-derecha-la-paz.png`: giro real con vialidad, edificios y áreas de
  OpenFreeMap alrededor de Antonio Navarro × Félix Ortega, La Paz.
- `glorieta.png`: fixture sintético de glorieta de cuatro brazos con isla.
- `puente.png`: fixture sintético de puente elevado con tablero y pilas.

## Qué hace el motor

1. `projection.ts`: proyecta la ruta a metros locales con la aproximación
   hacia arriba y recorta la ventana visible alrededor de la acción.
2. `vectorTiles.ts`: descarga teselas vectoriales de OpenFreeMap (z14) y lee
   vialidades, edificios, parques, usos de suelo y agua; la fuente es
   inyectable para usar después la caché offline `nortia://vector`.
3. `scene.ts`: prepara la escena (ruta suavizada, flecha, vialidad recortada,
   edificios extruidos y encuadre).
4. `geometry.ts`: genera mallas 3D: cintas extruidas para calzadas y ruta,
   polígonos triangulados, edificios, cuerdas discontinuas y tablero/pilas.
5. `renderer.ts`: renderiza con Three.js cargado solo en este módulo (WebGL),
   cámara ortográfica route-up, luz direccional con sombras, ruta ámbar
   elevada, brillo y viñeta en el contenedor. Devuelve una imagen PNG y libera
   el contexto WebGL; no deja un mapa oculto ni un segundo contexto vivo.

Detalles visuales pulidos: banqueta/guarnición alrededor de cada vialidad,
pasos peatonales de cebra en giros y carriles, degradado vertical en muros y
bases (contacto), azoteas en dos niveles con volumen de azotea, barandales y
pilas con dado en puentes, resplandor ámbar en tres capas y encuadre con mayor
ángulo isométrico en giros y puentes.

Paleta base: fondo `#051425`, vialidad `#40546a`, guarnición `#2d4359`,
edificios `#2f455c` / `#2b3b50` (azotea) / `#182b3e` (muro), ruta `#f2c200`,
marcas viales `#d7e2ef` y cebra `#e4edf7`.

## Pruebas

- Unitarias: `geometry.test.ts`, `projection.test.ts`, `scene.test.ts`,
  `vectorTiles.test.ts` (con una tesela real de La Paz como fixture).
- `pnpm --filter @nortia/web test`: 201 pruebas en 43 archivos, todas pasan.
- `pnpm --filter @nortia/web typecheck` y `pnpm --filter @nortia/web build`:
  pasan. El motor no entra al bundle principal mientras no se importe desde la
  app.
- Muestra en Chromium headless con WebGL por software a 640 × 640 y DPR 2:
  preparación ~0.1–1.1 ms, render + PNG ~250–530 ms por escena, 2.3–3.6 mil
  triángulos. En GPU real debería ser más rápido.

## Hallazgos para decidir la integración

- El lenguaje visual sí se acerca a las láminas 3D de Stitch en los tres
  arquetipos: fondo azul profundo, vialidad gris pizarra con grosor y marcas
  viales, ruta ámbar elevada con flecha y resplandor, edificios extruidos con
  sombra y viñeta.
- La geometría real de La Paz es más irregular y tiene menos edificios que las
  ilustraciones idealizadas de Stitch; el giro real se ve más limpio y oscuro.
- Falta definir en la integración: lectura de teselas desde la caché offline
  (`nortia://vector`), tiempo máximo de espera y caída a solo-ruta o al motor
  2D actual, caché por escena/tamaño, DPR máximo en móvil y prueba en GPU real.
- Siguientes mejoras opcionales si se integra: árboles/mobiliario ligero en
  manzanas con parque, variación de textura en azoteas y portal de túnel
  dedicado.
