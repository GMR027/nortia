import { useEffect, useRef } from 'react'
import { Map as MapLibreMap, Marker, setWorkerUrl } from 'maplibre-gl'
import type { StyleSpecification } from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import mercedesStyle from '../map/styles/mercedes2013.json'

setWorkerUrl(maplibreWorkerUrl)

type PlacePickerMapProps = {
  latitude: number
  longitude: number
  onChange: (latitude: number, longitude: number) => void
  label: string
}

export function PlacePickerMap({
  latitude,
  longitude,
  onChange,
  label,
}: PlacePickerMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markerRef = useRef<Marker | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const map = new MapLibreMap({
      container,
      style: mercedesStyle as unknown as StyleSpecification,
      center: [longitude, latitude],
      zoom: 13,
      attributionControl: false,
      fadeDuration: 0,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      maxPitch: 0,
    })

    const element = document.createElement('div')
    element.setAttribute('aria-hidden', 'true')
    element.style.width = '28px'
    element.style.height = '28px'
    element.style.borderRadius = '9999px'
    element.style.background = '#f2c200'
    element.style.border = '4px solid #ffffff'
    element.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.35)'

    const marker = new Marker({ element })
      .setLngLat([longitude, latitude])
      .addTo(map)

    const onClick = (event: { lngLat: { lat: number; lng: number } }) => {
      onChangeRef.current(event.lngLat.lat, event.lngLat.lng)
    }

    map.on('click', onClick)
    map.on('load', () => map.resize())

    mapRef.current = map
    markerRef.current = marker

    return () => {
      marker.remove()
      map.off('click', onClick)
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
    // El mapa se crea una sola vez; los cambios de punto se aplican abajo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    markerRef.current?.setLngLat([longitude, latitude])
  }, [latitude, longitude])

  return (
    <div className="relative overflow-hidden rounded-xl border border-map-border">
      <div
        ref={containerRef}
        className="h-56 w-full"
        role="application"
        aria-label={label}
      />
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer noopener"
        className="absolute bottom-2 right-2 rounded border border-map-border bg-map-primary-strong/90 px-2 py-1 text-sm text-map-text underline decoration-map-muted/40 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        © OpenStreetMap contributors
      </a>
    </div>
  )
}
