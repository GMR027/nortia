import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Map as MapLibreMap,
  Marker,
  setWorkerUrl,
  type AddLayerObject,
  type GeoJSONSource,
  type MapLibreEvent,
  type StyleSpecification,
} from 'maplibre-gl'
import {
  decodeValhallaShape,
  type ActiveTravelMode,
  type ValhallaTraceEdge,
  type ValhallaTrip,
} from '@nortia/shared'
import { MAPLIBRE_WORKER_URL } from '../map/maplibreWorker'
import { INITIAL_VIEW } from '../../map/config'
import { UserMarker } from '../marker/UserMarker'
import { offlineStyleFor } from '../offline/styles'
import { setOfflineDebugStyle } from '../offline/protocol'
import { useOnlineStatus } from '../offline/useOnlineStatus'
import { useMapPreferences } from '../map/MapPreferencesContext'
import { applyImmersive3DStyle } from '../map/immersiveStyle'
import {
  applyMapColorProfile,
  mapColorProfileKey,
  routeColorForProfile,
} from '../map/mapStyleProfiles'
import { useImmersive3D } from '../map/useImmersive3D'
import { useUserPreferences } from '../settings/UserPreferencesContext'
import { ROUTE_COLORS } from '../routing/constants'
import { bearingRelativeToMap, type LatLng } from './geo'
import { trimTripShapes, type NavigationMapView } from './navigation'
import { buildCorridorSegments } from './routeCorridor'
import { applyTrafficSignalLayer } from './trafficSignalLayer'
import { useTrafficSignals } from './useTrafficSignals'
import mercedesStyle from '../map/styles/mercedes2013.json'
import darkStyle from '../map/styles/dark.json'
import satelliteStyle from '../map/styles/satellite.json'

setWorkerUrl(MAPLIBRE_WORKER_URL)

const ROUTE_SOURCE_ID = 'route'
const ROUTE_HIGHLIGHT_LAYER_ID = 'route-highlight'
const ROUTE_FLOW_SOURCE_ID = 'route-flow'
const ROUTE_FLOW_LAYER_ID = 'route-flow-layer'

function flowGradient(phase: number): unknown {
  const stops = new Map<number, string>([
    [0, 'rgba(156, 196, 255, 0)'],
    [1, 'rgba(156, 196, 255, 0)'],
  ])
  const entries: Array<[number, string]> = [
    [phase - 0.12, 'rgba(156, 196, 255, 0)'],
    [phase - 0.03, 'rgba(224, 242, 255, 0.85)'],
    [phase, '#ffffff'],
    [phase + 0.03, 'rgba(224, 242, 255, 0.85)'],
    [phase + 0.12, 'rgba(156, 196, 255, 0)'],
  ]
  for (const [position, color] of entries) {
    if (position > 0 && position < 1) stops.set(position, color)
  }
  const ordered = [...stops.entries()].sort((left, right) => left[0] - right[0])
  return [
    'interpolate',
    ['linear'],
    ['line-progress'],
    ...ordered.flatMap(([position, color]) => [position, color]),
  ]
}

const styles: Record<'mercedes' | 'dark' | 'satellite', StyleSpecification> = {
  mercedes: mercedesStyle as unknown as StyleSpecification,
  dark: darkStyle as unknown as StyleSpecification,
  satellite: satelliteStyle as unknown as StyleSpecification,
}

type NavigationPosition = LatLng & {
  accuracy?: number
}

type NavigationMapProps = {
  trip: ValhallaTrip
  mode: ActiveTravelMode
  position: NavigationPosition | null
  heading: number | null
  is3D: boolean
  following: boolean
  northUp: boolean
  arrived: boolean
  finishLabel: string
  routeProgress: number
  routeEdges: ValhallaTraceEdge[][]
  onUserMove: () => void
  onViewChange: (view: NavigationMapView) => void
}

type RouteFeature = {
  type: 'Feature'
  geometry: {
    type: 'LineString'
    coordinates: Array<[number, number]>
  }
  properties: Record<string, never>
}

function destinationCoordinate(trip: ValhallaTrip): [number, number] | null {
  for (let index = trip.legs.length - 1; index >= 0; index -= 1) {
    const coordinates = decodeValhallaShape(trip.legs[index].shape)
    const last = coordinates[coordinates.length - 1]
    if (last) return [last[0], last[1]]
  }

  const location = trip.locations?.[trip.locations.length - 1]
  return location ? [location.lon, location.lat] : null
}

function createDestinationElement(): HTMLDivElement {
  const element = document.createElement('div')
  element.setAttribute('data-testid', 'navigation-destination')
  element.setAttribute('aria-hidden', 'true')
  element.style.pointerEvents = 'none'
  element.style.width = '44px'
  element.style.height = '56px'
  element.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 56" width="44" height="56">
    <ellipse cx="22" cy="52" rx="10" ry="3" fill="rgba(0, 0, 0, 0.35)" />
    <path d="M22 50 C10 34 6 26 6 19 a16 16 0 1 1 32 0 c0 7-4 15-16 31z" fill="#f2c200" stroke="#0b1a2b" stroke-width="3" />
    <circle cx="22" cy="19" r="9.5" fill="#0b1a2b" />
    <rect x="17.5" y="12" width="2" height="14" rx="1" fill="#f4f1e8" />
    <path d="M19.5 12 L28 15.5 L19.5 19 Z" fill="#f4f1e8" />
  </svg>`
  return element
}

function createFinishElement(label: string): HTMLDivElement {
  const element = document.createElement('div')
  element.setAttribute('data-testid', 'navigation-finish-flag')
  element.setAttribute('aria-hidden', 'true')
  element.style.pointerEvents = 'none'
  element.style.width = '88px'
  element.style.height = '86px'
  element.style.display = 'flex'
  element.style.flexDirection = 'column'
  element.style.alignItems = 'center'
  element.style.justifyContent = 'center'
  element.style.filter = 'drop-shadow(0 3px 7px rgba(0, 0, 0, 0.45))'
  element.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56" width="56" height="56">
    <circle cx="28" cy="28" r="24" fill="#f4f1e8" stroke="#0b1a2b" stroke-width="4" />
    <path d="M18 12v33" stroke="#0b1a2b" stroke-width="3.6" stroke-linecap="round" />
    <rect x="20.5" y="15" width="25" height="17" rx="2" fill="#ffffff" stroke="#0b1a2b" stroke-width="2.2" />
    <path d="M22 16h7.67v7.5H22zM37.34 16H45v7.5h-7.66zM29.67 23.5h7.67V31h-7.67z" fill="#0b1a2b" />
  </svg>`
  const badge = document.createElement('span')
  badge.textContent = label
  badge.style.marginTop = '-4px'
  badge.style.padding = '1px 8px'
  badge.style.borderRadius = '999px'
  badge.style.border = '1.5px solid #f2c200'
  badge.style.background = '#0b1a2b'
  badge.style.color = '#f4f1e8'
  badge.style.fontFamily = 'Inter, Arial, sans-serif'
  badge.style.fontSize = '11px'
  badge.style.fontWeight = '800'
  badge.style.lineHeight = '1.5'
  badge.style.letterSpacing = '0.08em'
  badge.style.textTransform = 'uppercase'
  element.appendChild(badge)
  return element
}

function routeFeatures(
  trip: ValhallaTrip,
  progress: number,
  immersive: boolean,
): RouteFeature[] {
  const shapes = immersive
    ? trimTripShapes(trip, progress)
    : trip.legs
        .map((leg) => decodeValhallaShape(leg.shape))
        .filter((coordinates) => coordinates.length >= 2)

  return shapes.map((coordinates) => ({
    type: 'Feature',
    geometry: { type: 'LineString', coordinates },
    properties: {},
  }))
}

function ensureRouteLayers(
  map: MapLibreMap,
  color: string,
  immersive: boolean,
) {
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

  const casingWidth = immersive ? 20 : 10
  const routeWidth = immersive ? 14 : 7

  map.setPaintProperty('route-casing', 'line-color', '#ffffff')
  map.setPaintProperty('route-casing', 'line-width', casingWidth)
  map.setPaintProperty('route', 'line-color', color)
  map.setPaintProperty('route', 'line-width', routeWidth)
  if (map.getLayer('route-glow')) {
    map.setPaintProperty('route-glow', 'line-color', color)
    map.setPaintProperty('route-glow', 'line-width', immersive ? 36 : 16)
    map.setPaintProperty('route-glow', 'line-opacity', immersive ? 0.38 : 0.2)
    map.setPaintProperty('route-glow', 'line-blur', immersive ? 14 : 8)
  }

  if (!map.getLayer(ROUTE_HIGHLIGHT_LAYER_ID)) {
    const highlight: AddLayerObject = {
      id: ROUTE_HIGHLIGHT_LAYER_ID,
      type: 'line',
      source: ROUTE_SOURCE_ID,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#ffffff',
        'line-width': 2,
        'line-opacity': 0.55,
      },
    }
    map.addLayer(
      highlight,
      map.getLayer('water-label') ? 'water-label' : undefined,
    )
  }
  map.setLayoutProperty(
    ROUTE_HIGHLIGHT_LAYER_ID,
    'visibility',
    immersive ? 'visible' : 'none',
  )

  if (immersive) {
    if (!map.getLayer(ROUTE_FLOW_LAYER_ID)) {
      const flowLayer = {
        id: ROUTE_FLOW_LAYER_ID,
        type: 'line',
        source: ROUTE_FLOW_SOURCE_ID,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-width': 5,
          'line-opacity': 0.95,
          'line-gradient': flowGradient(0.35),
        },
      } as unknown as AddLayerObject
      map.addLayer(
        flowLayer,
        map.getLayer('water-label') ? 'water-label' : undefined,
      )
    }
    map.setLayoutProperty(ROUTE_FLOW_LAYER_ID, 'visibility', 'visible')
  } else if (map.getLayer(ROUTE_FLOW_LAYER_ID)) {
    map.setLayoutProperty(ROUTE_FLOW_LAYER_ID, 'visibility', 'none')
  }
}

export function NavigationMap({
  trip,
  mode,
  position,
  heading,
  is3D,
  following,
  northUp,
  arrived,
  finishLabel,
  routeProgress,
  routeEdges,
  onUserMove,
  onViewChange,
}: NavigationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const onUserMoveRef = useRef(onUserMove)
  const onViewChangeRef = useRef(onViewChange)
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const { resolvedMapStyle: mapStyle, activeColorProfile } = useMapPreferences()
  const { enabled: immersive3D } = useImmersive3D()
  // El marcador vive en una capa HTML que no gira con el mapa. Convierte el
  // rumbo GPS a orientación de pantalla para que coincida con la calle vertical.
  const markerBearing =
    heading === null
      ? null
      : bearingRelativeToMap(heading, map?.getBearing() ?? 0)
  const { preferences } = useUserPreferences()
  const reduceMotion = preferences.a11yReduceMotion
  const signalsActive =
    immersive3D && is3D && (mode === 'car' || mode === 'truck')
  const corridorSegments = useMemo(
    () =>
      signalsActive
        ? buildCorridorSegments(trip, routeProgress, routeEdges)
        : [],
    [routeEdges, routeProgress, trip, signalsActive],
  )
  const trafficSignals = useTrafficSignals(corridorSegments, signalsActive)
  const online = useOnlineStatus()
  const onlineRef = useRef(online)
  const mapStyleRef = useRef(mapStyle)
  const colorProfileRef = useRef(activeColorProfile)
  const appliedStyleRef = useRef<string | null>(null)

  onUserMoveRef.current = onUserMove
  onViewChangeRef.current = onViewChange
  onlineRef.current = online
  mapStyleRef.current = mapStyle
  colorProfileRef.current = activeColorProfile

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const start: [number, number] = trip.locations?.[0]
      ? [trip.locations[0].lon, trip.locations[0].lat]
      : INITIAL_VIEW.center
    const initialOnline = onlineRef.current
    const initialStyle = mapStyleRef.current

    const instance = new MapLibreMap({
      container,
      style: applyMapColorProfile(
        initialOnline ? styles[initialStyle] : offlineStyleFor(initialStyle),
        colorProfileRef.current,
      ),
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
    appliedStyleRef.current = `${initialStyle}:${initialOnline ? 'online' : 'offline'}:${mapColorProfileKey(colorProfileRef.current)}`
    setOfflineDebugStyle(!initialOnline)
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

    let viewFrame = 0
    const emitView = () => {
      viewFrame = 0
      onViewChangeRef.current({
        zoom: instance.getZoom(),
        latitude: instance.getCenter().lat,
        bearing: instance.getBearing(),
      })
    }
    const scheduleView = () => {
      if (viewFrame) return
      viewFrame = window.requestAnimationFrame(emitView)
    }
    instance.on('move', scheduleView)
    instance.on('moveend', scheduleView)
    emitView()

    if (import.meta.env.DEV) {
      ;(
        window as unknown as { __nortiaNavigationMap?: MapLibreMap }
      ).__nortiaNavigationMap = instance
    }

    return () => {
      resizeObserver?.disconnect()
      window.cancelAnimationFrame(viewFrame)
      instance.off('dragstart', onUserMoveEvent)
      instance.off('zoomstart', onUserMoveEvent)
      instance.off('rotatestart', onUserMoveEvent)
      instance.off('pitchstart', onUserMoveEvent)
      instance.off('move', scheduleView)
      instance.off('moveend', scheduleView)
      if (import.meta.env.DEV) {
        ;(
          window as unknown as { __nortiaNavigationMap?: MapLibreMap }
        ).__nortiaNavigationMap = undefined
      }
      mapRef.current = null
      setMap(null)
      instance.remove()
    }
  }, [])

  useEffect(() => {
    if (!map) return

    const key = `${mapStyle}:${online ? 'online' : 'offline'}:${mapColorProfileKey(activeColorProfile)}`
    if (appliedStyleRef.current === key) return

    appliedStyleRef.current = key
    setOfflineDebugStyle(!online)
    map.setStyle(
      applyMapColorProfile(
        online ? styles[mapStyle] : offlineStyleFor(mapStyle),
        activeColorProfile,
      ),
      { diff: false },
    )
  }, [activeColorProfile, map, mapStyle, online])

  useEffect(() => {
    if (!map) return

    const destination = destinationCoordinate(trip)
    if (!destination) return

    const marker = new Marker({
      element: arrived
        ? createFinishElement(finishLabel)
        : createDestinationElement(),
      anchor: arrived ? 'center' : 'bottom',
    })
      .setLngLat(destination)
      .addTo(map)

    return () => {
      marker.remove()
    }
  }, [arrived, finishLabel, map, trip])

  useEffect(() => {
    if (!map) return

    const applyStyle = () =>
      applyImmersive3DStyle(map, mapStyle, immersive3D, activeColorProfile)

    map.on('style.load', applyStyle)
    applyStyle()

    return () => {
      map.off('style.load', applyStyle)
    }
  }, [activeColorProfile, immersive3D, map, mapStyle])

  useEffect(() => {
    if (!map) return

    const applySignals = () => {
      try {
        applyTrafficSignalLayer(map, trafficSignals, signalsActive)
      } catch {
        // El estilo todavía se está cargando; style.load vuelve a intentarlo.
      }
    }

    map.on('style.load', applySignals)
    applySignals()

    return () => {
      map.off('style.load', applySignals)
    }
  }, [map, trafficSignals, signalsActive])

  useEffect(() => {
    if (!map) return

    const color = routeColorForProfile(activeColorProfile) ?? ROUTE_COLORS[mode]
    const data = {
      type: 'FeatureCollection' as const,
      features: routeFeatures(trip, routeProgress, immersive3D),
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

        let flowSource = map.getSource(ROUTE_FLOW_SOURCE_ID) as
          | GeoJSONSource
          | undefined
        if (!flowSource) {
          map.addSource(ROUTE_FLOW_SOURCE_ID, {
            type: 'geojson',
            data,
            lineMetrics: true,
          } as never)
          flowSource = map.getSource(ROUTE_FLOW_SOURCE_ID) as GeoJSONSource
        } else {
          flowSource.setData(data)
        }

        ensureRouteLayers(map, color, immersive3D)
      } catch {
        // El estilo todavía se está cargando; style.load vuelve a intentarlo.
      }
    }

    map.on('style.load', apply)
    apply()

    return () => {
      map.off('style.load', apply)
    }
  }, [activeColorProfile, immersive3D, map, mode, routeProgress, trip])

  useEffect(() => {
    if (!map || !immersive3D || reduceMotion) return

    let frame = 0
    let lastUpdate = 0
    const tick = (now: number) => {
      if (now - lastUpdate >= 50) {
        lastUpdate = now
        try {
          if (map.getLayer(ROUTE_FLOW_LAYER_ID)) {
            map.setPaintProperty(
              ROUTE_FLOW_LAYER_ID,
              'line-gradient',
              flowGradient((now % 2600) / 2600) as never,
            )
          }
        } catch {
          // El estilo puede estar cargando; seguimos intentando.
        }
      }
      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)

    return () => window.cancelAnimationFrame(frame)
  }, [immersive3D, map, reduceMotion])

  useEffect(() => {
    if (!map || !northUp) return
    map.easeTo({ bearing: 0, duration: 400, essential: true })
  }, [map, northUp])

  useEffect(() => {
    if (!map || !position) return

    const immersiveCamera = immersive3D && is3D
    const targetPitch = is3D ? (immersive3D ? 58 : 45) : 0

    if (following) {
      const height = containerRef.current?.clientHeight ?? 0
      const offset: [number, number] = immersiveCamera
        ? [0, Math.min(140, Math.max(48, height * 0.14))]
        : [0, 0]

      map.easeTo({
        center: [position.lng, position.lat],
        bearing: is3D && !northUp ? (heading ?? 0) : 0,
        pitch: targetPitch,
        zoom: Math.max(immersiveCamera ? 18 : 16, map.getZoom()),
        offset,
        duration: 550,
        essential: true,
      })

      try {
        if (is3D && !immersive3D && map.getSource('terrain')) {
          map.setTerrain({ source: 'terrain', exaggeration: 1.1 })
        } else {
          // Vialidades planas: en modo inmersivo el terreno se aplana.
          map.setTerrain(null)
        }
      } catch {
        // El terreno puede tardar en estar listo; el pitch ya se aplicó.
      }

      return
    }

    if (!is3D && map.getPitch() !== 0) {
      map.easeTo({ pitch: 0, bearing: 0, duration: 300 })
    } else if (is3D && Math.abs(map.getPitch() - targetPitch) > 0.5) {
      map.easeTo({ pitch: targetPitch, duration: 300 })
    }
  }, [following, heading, immersive3D, is3D, map, northUp, position])

  return (
    <>
      <div
        ref={containerRef}
        data-testid="navigation-map"
        data-immersive-3d={immersive3D ? 'true' : 'false'}
        data-corridor-3d={signalsActive ? 'true' : 'false'}
        data-traffic-signals={trafficSignals.length}
        data-arrived={arrived ? 'true' : 'false'}
        className="absolute inset-0 h-full w-full"
      />
      <UserMarker
        map={map}
        position={position}
        bearing={markerBearing}
        night={mapStyle === 'dark'}
        immersive={immersive3D}
      />
    </>
  )
}
