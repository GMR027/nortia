import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Map, NavigationControl, ScaleControl, setWorkerUrl } from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { EMPTY_STYLE, INITIAL_VIEW } from '../map/config'

// MapLibre usa un hilo aparte para preparar el mapa. Vite necesita la ruta
// explícita para encontrarlo en desarrollo y en la versión compilada.
setWorkerUrl(maplibreWorkerUrl)

export function MapView() {
  const containerRef = useRef<HTMLDivElement>(null)
  const { t } = useTranslation('map')

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const map = new Map({
      container,
      style: EMPTY_STYLE,
      center: INITIAL_VIEW.center,
      zoom: INITIAL_VIEW.zoom,
      attributionControl: false,
      fadeDuration: 0,
    })

    map.addControl(new NavigationControl({ showCompass: false }), 'bottom-left')
    map.addControl(new ScaleControl({ unit: 'metric', maxWidth: 110 }), 'bottom-left')

    return () => {
      map.remove()
    }
  }, [])

  return (
    <div
      ref={containerRef}
      className="absolute inset-0"
      role="application"
      aria-label={t('ariaLabel', { city: INITIAL_VIEW.city })}
    />
  )
}
