import { useEffect } from 'react'
import type {
  AddLayerObject,
  FilterSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
} from 'maplibre-gl'
import { decodeValhallaShape } from '@nortia/shared'
import { useMap } from '../map/MapContext'
import { useMapPreferences } from '../map/MapPreferencesContext'
import { ROUTE_COLORS } from './constants'
import { routeColorForProfile } from '../map/mapStyleProfiles'
import { useRoutePlanner } from './RoutePlannerContext'

const ROUTE_SOURCE_ID = 'route'
const ALTERNATES_LAYER_ID = 'nortia-route-alternates'
const STOPS_SOURCE_ID = 'nortia-route-stops'
const STOPS_HALO_LAYER_ID = 'nortia-route-stops-halo'
const STOPS_LAYER_ID = 'nortia-route-stops-circle'
const STOPS_LABEL_LAYER_ID = 'nortia-route-stops-label'

type RouteFeature = {
  type: 'Feature'
  geometry: {
    type: 'LineString'
    coordinates: Array<[number, number]>
  }
  properties: {
    routeIndex: number
    selected: boolean
  }
}

type StopFeature = {
  type: 'Feature'
  geometry: {
    type: 'Point'
    coordinates: [number, number]
  }
  properties: {
    kind: 'origin' | 'stop' | 'destination'
    label: string
  }
}

function ensureRouteLayers(map: MapLibreMap) {
  if (!map.getLayer('route-casing')) {
    const casing: AddLayerObject = {
      id: 'route-casing',
      type: 'line',
      source: ROUTE_SOURCE_ID,
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#ffffff',
        'line-width': 10,
        'line-opacity': 0.9,
      },
    }
    map.addLayer(casing)
  }

  if (!map.getLayer('route')) {
    const line: AddLayerObject = {
      id: 'route',
      type: 'line',
      source: ROUTE_SOURCE_ID,
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#f2c200',
        'line-width': 7,
      },
    }
    map.addLayer(line)
  }
}

function applyRoute(
  map: MapLibreMap,
  routes: RouteFeature[],
  stops: StopFeature[],
  color: string,
) {
  const routeData = {
    type: 'FeatureCollection' as const,
    features: routes,
  }
  const stopData = {
    type: 'FeatureCollection' as const,
    features: stops,
  }

  let routeSource = map.getSource(ROUTE_SOURCE_ID) as GeoJSONSource | undefined

  if (!routeSource) {
    map.addSource(ROUTE_SOURCE_ID, { type: 'geojson', data: routeData })
    routeSource = map.getSource(ROUTE_SOURCE_ID) as GeoJSONSource
  } else {
    routeSource.setData(routeData)
  }

  ensureRouteLayers(map)

  const selected: FilterSpecification = [
    '==',
    ['get', 'selected'],
    true,
  ]
  const alternatives: FilterSpecification = [
    '==',
    ['get', 'selected'],
    false,
  ]

  map.setFilter('route-casing', selected)
  map.setFilter('route', selected)
  map.setPaintProperty('route-casing', 'line-color', '#ffffff')
  map.setPaintProperty('route-casing', 'line-width', 10)
  map.setPaintProperty('route-casing', 'line-opacity', 0.9)
  map.setPaintProperty('route', 'line-color', color)
  map.setPaintProperty('route', 'line-width', 7)
  map.setPaintProperty('route', 'line-opacity', 1)
  if (map.getLayer('route-glow')) {
    map.setPaintProperty('route-glow', 'line-color', color)
    map.setPaintProperty('route-glow', 'line-width', 16)
    map.setPaintProperty('route-glow', 'line-opacity', 0.2)
  }

  if (!map.getLayer(ALTERNATES_LAYER_ID)) {
    const layer: AddLayerObject = {
      id: ALTERNATES_LAYER_ID,
      type: 'line',
      source: ROUTE_SOURCE_ID,
      filter: alternatives,
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': color,
        'line-width': 4,
        'line-opacity': 0.35,
      },
    }
    map.addLayer(layer, map.getLayer('route') ? 'route' : undefined)
  } else {
    map.setFilter(ALTERNATES_LAYER_ID, alternatives)
    map.setPaintProperty(ALTERNATES_LAYER_ID, 'line-color', color)
    map.setPaintProperty(ALTERNATES_LAYER_ID, 'line-width', 4)
    map.setPaintProperty(ALTERNATES_LAYER_ID, 'line-opacity', 0.35)
  }

  let stopSource = map.getSource(STOPS_SOURCE_ID) as GeoJSONSource | undefined

  if (!stopSource) {
    map.addSource(STOPS_SOURCE_ID, { type: 'geojson', data: stopData })
    stopSource = map.getSource(STOPS_SOURCE_ID) as GeoJSONSource
  } else {
    stopSource.setData(stopData)
  }

  if (!map.getLayer(STOPS_HALO_LAYER_ID)) {
    map.addLayer({
      id: STOPS_HALO_LAYER_ID,
      type: 'circle',
      source: STOPS_SOURCE_ID,
      paint: {
        'circle-radius': 10,
        'circle-color': '#ffffff',
        'circle-opacity': 0.95,
      },
    })
  }

  if (!map.getLayer(STOPS_LAYER_ID)) {
    map.addLayer({
      id: STOPS_LAYER_ID,
      type: 'circle',
      source: STOPS_SOURCE_ID,
      paint: {
        'circle-radius': 7,
        'circle-color': [
          'match',
          ['get', 'kind'],
          'origin',
          ROUTE_COLORS.walk,
          'destination',
          ROUTE_COLORS.car,
          '#f2c200',
        ],
        'circle-stroke-color': '#0b1a2b',
        'circle-stroke-width': 1,
      },
    })
  }

  if (!map.getLayer(STOPS_LABEL_LAYER_ID)) {
    map.addLayer({
      id: STOPS_LABEL_LAYER_ID,
      type: 'symbol',
      source: STOPS_SOURCE_ID,
      layout: {
        'text-field': ['get', 'label'],
        'text-font': ['Noto Sans Bold'],
        'text-size': 11,
        'text-allow-overlap': true,
        'text-ignore-placement': true,
      },
      paint: {
        'text-color': [
          'match',
          ['get', 'kind'],
          'stop',
          '#0b1a2b',
          '#f4f1e8',
        ],
      },
    })
  }

  // La ruta seleccionada va por encima de las alternativas y las paradas
  // quedan encima de la línea para que siempre se puedan leer.
  map.triggerRepaint()
}

export function RouteLayer() {
  const { map } = useMap()
  const { resolvedMapStyle: mapStyle, activeColorProfile } = useMapPreferences()
  const { candidates, selectedIndex, mode, slots } = useRoutePlanner()
  const routeColor = routeColorForProfile(activeColorProfile) ?? ROUTE_COLORS[mode]

  useEffect(() => {
    if (!map) return

    const routes: RouteFeature[] = []

    candidates.forEach((candidate, routeIndex) => {
      candidate.trip.legs.forEach((leg) => {
        const coordinates = decodeValhallaShape(leg.shape)
        if (coordinates.length < 2) return

        routes.push({
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates,
          },
          properties: {
            routeIndex,
            selected: routeIndex === selectedIndex,
          },
        })
      })
    })

    const stops: StopFeature[] = []
    let stopNumber = 0

    for (const slot of slots) {
      if (slot.role === 'stop') stopNumber += 1
      if (!slot.point) continue

      const label =
        slot.role === 'origin'
          ? 'A'
          : slot.role === 'destination'
            ? 'B'
            : String(stopNumber)

      stops.push({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [slot.point.lng, slot.point.lat],
        },
        properties: {
          kind: slot.role,
          label,
        },
      })
    }

    const apply = () => {
      try {
        applyRoute(map, routes, stops, routeColor)
      } catch {
        // El estilo todavía se está cargando; style.load vuelve a intentarlo.
      }
    }

    map.on('style.load', apply)
    apply()

    return () => {
      map.off('style.load', apply)
    }
  }, [activeColorProfile, candidates, map, mapStyle, mode, routeColor, selectedIndex, slots])

  return null
}
