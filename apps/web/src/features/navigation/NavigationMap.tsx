import { useEffect, useRef, useState } from 'react'
import {
  Map as MapLibreMap,
  Marker,
  setWorkerUrl,
  type AddLayerObject,
  type GeoJSONSource,
  type MapLibreEvent,
  type StyleSpecification,
} from 'maplibre-gl'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import {
  decodeValhallaShape,
  type ActiveTravelMode,
  type ValhallaTrip,
} from '@nortia/shared'
import { INITIAL_VIEW } from '../../map/config'
import { useMapPreferences } from '../map/MapPreferencesContext'
import { ROUTE_COLORS } from '../routing/constants'
import type { LatLng } from './geo'
import mercedesStyle from '../map/styles/mercedes2013.json'
import darkStyle from '../map/styles/dark.json'
import satelliteStyle from '../map/styles/satellite.json'

setWorkerUrl(maplibreWorkerUrl)

const ROUTE_SOURCE_ID = 'route'

const styles: Record<'mercedes' | 'dark' | 'satellite', StyleSpecification> = {
  mercedes: mercedesStyle as StyleSpecification,
  dark: darkStyle as StyleSpecification,
  satellite: satelliteStyle as StyleSpecification,
}

type NavigationMapProps = {
  trip: ValhallaTrip
  mode: ActiveTravelMode
  position: LatLng | null
  heading: number | null
  is3D: boolean
  following: boolean
  onUserMove: () => void
}

type RouteFeature = {
  type: 'Feature'
  geometry: {
    type: 'LineString'
    coordinates: Array<[number, number]>
  }
  properties: Record<string, never>
}

function routeFeatures(trip: ValhallaTrip): RouteFeature[] {
  const features: RouteFeature[] = []

  for (const leg of trip.legs) {
    const coordinates = decodeValhallaShape(leg.shape)
    if (coordinates.length < 2) continue

    features.push({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates },
      properties: {},
    })
  }

  return features
}

function ensureRouteLayers(map: MapLibreMap, color: string) {
  if (!map.getLayer('route-casing')) {
    const casing: AddLayerObject = {
      id: 'route-casing',
      type: 'line',
      source: ROUTE_SOURCE_ID,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': 10 },
    }
    map.addLayer(casing)
  }

  if (!map.getLayer('route')) {
    const line: AddLayerObject = {
      id: 'route',
      type: 'line',
      source: ROUTE_SOURCE_ID,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': color, 'line-width': 7 },
    }
    map.addLayer(line)
  }

  map.setPaintProperty('route-casing', 'line-color', '#ffffff')
  map.setPaintProperty('route-casing', 'line-width', 10)
  map.setPaintProperty('route', 'line-color', color)
  map.setPaintProperty('route', 'line-width', 7)
}

function createPuck() {
  const element = document.createElement('div')
  element.setAttribute('aria-hidden', 'true')
  element.style.width = '46px'
  element.style.height = '46px'
  element.style.pointerEvents = 'none'
  element.innerHTML = `
    <svg width="46" height="46" viewBox="0 0 46 46" xmlns="http://www.w3.org/2000/svg">
      <circle cx="23" cy="23" r="21" fill="#0b1a2b" stroke="#ffffff" stroke-width="2.5" />
      <g class="navigation-puck-arrow" transform="rotate(0 23 23)">
        <path d="M23 9 L32 31 L23 27 L14 31 Z" fill="#9cc4ff" stroke="#07111c" stroke-width="1.2" stroke-linejoin="round" />
      </g>
    </svg>
  `
  return element
}

export function NavigationMap({
  trip,
  mode,
  position,
  heading,
  is3D,
  following,
  onUserMove,
}: NavigationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markerRef = useRef<Marker | null>(null)
  const markerArrowRef = useRef<SVGGElement | null>(null)
  const onUserMoveRef = useRef(onUserMove)
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const { mapStyle } = useMapPreferences()

  onUserMoveRef.current = onUserMove

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const start: [number, number] = trip.locations?.[0]
      ? [trip.locations[0].lon, trip.locations[0].lat]
      : INITIAL_VIEW.center

    const instance = new MapLibreMap({
      container,
      style: styles[mapStyle],
      center: start,
      zoom: 16,
      pitch: 45,
      bearing: 0,
      attributionControl: false,
      maxPitch: 60,
      dragRotate: true,
      fadeDuration: 0,
    })

    mapRef.current = instance
    setMap(instance)

    // El split cambia el tamaño del contenedor; MapLibre debe recalcularlo.
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => instance.resize())
        : null
    resizeObserver?.observe(container)

    const onUserMoveEvent = (event: MapLibreEvent) => {
      if (!event.originalEvent) return
      onUserMoveRef.current()
    }

    instance.on('dragstart', onUserMoveEvent)
    instance.on('zoomstart', onUserMoveEvent)
    instance.on('rotatestart', onUserMoveEvent)
    instance.on('pitchstart', onUserMoveEvent)

    if (import.meta.env.DEV) {
      ;(
        window as unknown as { __nortiaNavigationMap?: MapLibreMap }
      ).__nortiaNavigationMap = instance
    }

    return () => {
      resizeObserver?.disconnect()
      markerRef.current?.remove()
      markerRef.current = null
      markerArrowRef.current = null
      instance.off('dragstart', onUserMoveEvent)
      instance.off('zoomstart', onUserMoveEvent)
      instance.off('rotatestart', onUserMoveEvent)
      instance.off('pitchstart', onUserMoveEvent)
      if (import.meta.env.DEV) {
        ;(
          window as unknown as { __nortiaNavigationMap?: MapLibreMap }
        ).__nortiaNavigationMap = undefined
      }
      mapRef.current = null
      setMap(null)
      instance.remove()
    }
  }, [mapStyle])

  useEffect(() => {
    if (!map) return

    const color = ROUTE_COLORS[mode]
    const data = {
      type: 'FeatureCollection' as const,
      features: routeFeatures(trip),
    }

    const apply = () => {
      try {
        let source = map.getSource(ROUTE_SOURCE_ID) as
          | GeoJSONSource
          | undefined

        if (!source) {
          map.addSource(ROUTE_SOURCE_ID, { type: 'geojson', data })
          source = map.getSource(ROUTE_SOURCE_ID) as GeoJSONSource
        } else {
          source.setData(data)
        }

        ensureRouteLayers(map, color)
      } catch {
        // El estilo todavía se está cargando; style.load vuelve a intentarlo.
      }
    }

    map.on('style.load', apply)
    apply()

    return () => {
      map.off('style.load', apply)
    }
  }, [map, mode, trip])

  useEffect(() => {
    if (!map) return

    if (!position) {
      markerRef.current?.remove()
      markerRef.current = null
      markerArrowRef.current = null
      return
    }

    if (!markerRef.current) {
      const element = createPuck()
      markerArrowRef.current = element.querySelector(
        '.navigation-puck-arrow',
      ) as SVGGElement | null

      markerRef.current = new Marker({ element, anchor: 'center' })
        .setLngLat([position.lng, position.lat])
        .addTo(map)
    } else {
      markerRef.current.setLngLat([position.lng, position.lat])
    }

    markerArrowRef.current?.setAttribute(
      'transform',
      `rotate(${heading ?? 0} 23 23)`,
    )
  }, [heading, map, position])

  useEffect(() => {
    if (!map || !position) return

    if (following) {
      map.easeTo({
        center: [position.lng, position.lat],
        bearing: is3D ? (heading ?? 0) : 0,
        pitch: is3D ? 45 : 0,
        zoom: Math.max(16, map.getZoom()),
        duration: 550,
        essential: true,
      })

      try {
        if (is3D && map.getSource('terrain')) {
          map.setTerrain({ source: 'terrain', exaggeration: 1.1 })
        } else {
          map.setTerrain(null)
        }
      } catch {
        // El terreno puede tardar en estar listo; el pitch ya se aplicó.
      }

      return
    }

    if (!is3D && map.getPitch() !== 0) {
      map.easeTo({ pitch: 0, bearing: 0, duration: 300 })
    } else if (is3D && map.getPitch() !== 45) {
      map.easeTo({ pitch: 45, duration: 300 })
    }
  }, [following, heading, is3D, map, position])

  return (
    <div
      ref={containerRef}
      data-testid="navigation-map"
      className="absolute inset-0 h-full w-full"
    />
  )
}
