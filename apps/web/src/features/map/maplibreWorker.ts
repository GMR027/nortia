import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

// En el primer despliegue el worker se sirvió con un Content-Type incorrecto y
// algunos navegadores guardaron esa respuesta en caché. La query cambia la URL
// para forzar la descarga de la copia ya corregida.
export const MAPLIBRE_WORKER_URL = `${maplibreWorkerUrl}?v=2`
