import { useEffect, useRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Marker, type Map as MapLibreMap } from 'maplibre-gl'
import type { LatLng } from '../navigation/geo'
import { MarkerVisual } from './MarkerVisual'
import { useMarkerSettings } from './useMarkerSettings'

type UserMarkerProps = {
  map: MapLibreMap | null
  position: (LatLng & { accuracy?: number }) | null
  bearing: number | null
  night: boolean
  immersive?: boolean
}

/**
 * Marcador de posición sobre MapLibre. El elemento lo posiciona MapLibre;
 * dentro, React dibuja el preset y la rotación suave.
 */
export function UserMarker({
  map,
  position,
  bearing,
  night,
  immersive = false,
}: UserMarkerProps) {
  const { settings, imageUrl } = useMarkerSettings()
  const markerRef = useRef<Marker | null>(null)
  const rootRef = useRef<Root | null>(null)
  const hasPosition = Boolean(position)

  useEffect(() => {
    if (!map || !position) {
      markerRef.current?.remove()
      markerRef.current = null
      rootRef.current?.unmount()
      rootRef.current = null
      return
    }

    const element = document.createElement('div')
    element.style.display = 'inline-block'
    element.style.lineHeight = '0'
    element.style.pointerEvents = 'none'

    const root = createRoot(element)
    rootRef.current = root
    root.render(
      <MarkerVisual
        settings={settings}
        imageUrl={imageUrl}
        bearing={bearing}
        accuracy={position.accuracy ?? null}
        night={night}
        immersive={immersive}
      />,
    )

    const marker = new Marker({
      element,
      anchor: settings.anchor,
    })
      .setLngLat([position.lng, position.lat])
      .addTo(map)

    markerRef.current = marker

    return () => {
      marker.remove()
      markerRef.current = null
      root.unmount()
      rootRef.current = null
    }
    // La posición se actualiza aparte para no recrear el marcador en cada GPS.
  }, [hasPosition, map, settings.anchor])

  useEffect(() => {
    if (!position) return
    markerRef.current?.setLngLat([position.lng, position.lat])
  }, [position])

  useEffect(() => {
    rootRef.current?.render(
      <MarkerVisual
        settings={settings}
        imageUrl={imageUrl}
        bearing={bearing}
        accuracy={position?.accuracy ?? null}
        night={night}
        immersive={immersive}
      />,
    )

    if (position) {
      markerRef.current?.setLngLat([position.lng, position.lat])
    }
  }, [bearing, imageUrl, immersive, night, position, settings])

  return null
}
