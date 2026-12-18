import { useEffect } from 'react'
import type {
  AddLayerObject,
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  MapLayerMouseEvent,
} from 'maplibre-gl'
import { useMap } from '../map/MapContext'
import { useMapPreferences } from '../map/MapPreferencesContext'
import { usePOI } from './POIContext'
import { createPOIIconDataUrl } from './icons'
import {
  POI_CLICKABLE_LAYERS,
  POI_CLUSTER_COUNT_LAYER_ID,
  POI_CLUSTER_LAYER_ID,
  POI_CLUSTER_OPTIONS,
  POI_POINT_LAYER_ID,
  POI_SELECTED_LAYER_ID,
  POI_SOURCE_ID,
} from './layerIds'
import type { POICategory, POI } from './types'

function buildFeatureCollection(
  pois: POI[],
  categories: POICategory[],
  selectedId: string | null,
) {
  const iconByCategory = new Map(
    categories.map((category) => [category.slug, category.icon]),
  )

  return {
    type: 'FeatureCollection' as const,
    features: pois.map((poi) => ({
      type: 'Feature' as const,
      id: poi.id,
      geometry: {
        type: 'Point' as const,
        coordinates: [poi.longitude, poi.latitude],
      },
      properties: {
        id: poi.id,
        category: poi.category,
        icon: iconByCategory.get(poi.category) ?? 'map-pin',
        selected: poi.id === selectedId,
      },
    })),
  }
}

// Icono al doble de resolución para que el escalado hasta 2.0× no pixele.
const POI_IMAGE_SIZE = 64
const POI_BASE_IMAGE_SIZE = 32

function ensureIcons(map: MapLibreMap, categories: POICategory[]) {
  for (const category of categories) {
    const imageId = `poi-${category.icon}`
    if (map.hasImage(imageId)) continue

    const image = new Image(POI_IMAGE_SIZE, POI_IMAGE_SIZE)
    image.onload = () => {
      try {
        if (!map.hasImage(imageId)) map.addImage(imageId, image)
      } catch {
        // El estilo cambió mientras cargaba el icono; se reintenta en style.load.
      }
    }
    image.src = createPOIIconDataUrl(category.icon, POI_IMAGE_SIZE)
  }
}

function clusterRadiusExpression(
  markerSize: number,
): ExpressionSpecification {
  return [
    'step',
    ['get', 'point_count'],
    16 * markerSize,
    10,
    20 * markerSize,
    50,
    25 * markerSize,
  ]
}

function addLayers(
  map: MapLibreMap,
  iconSize: number,
  markerSize: number,
) {
  const layers: AddLayerObject[] = [
    {
      id: POI_SELECTED_LAYER_ID,
      type: 'circle',
      source: POI_SOURCE_ID,
      filter: ['==', ['get', 'selected'], true],
      paint: {
        'circle-radius': 19 * markerSize,
        'circle-color': 'rgba(0, 0, 0, 0)',
        'circle-stroke-color': '#f2c200',
        'circle-stroke-width': 3,
      },
    },
    {
      id: POI_POINT_LAYER_ID,
      type: 'symbol',
      source: POI_SOURCE_ID,
      filter: ['!', ['has', 'point_count']],
      layout: {
        'icon-image': ['concat', 'poi-', ['get', 'icon']],
        'icon-size': iconSize,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    },
    {
      id: POI_CLUSTER_LAYER_ID,
      type: 'circle',
      source: POI_SOURCE_ID,
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': '#f2c200',
        'circle-radius': clusterRadiusExpression(markerSize),
        'circle-stroke-color': '#0b1a2b',
        'circle-stroke-width': 2,
      },
    },
    {
      id: POI_CLUSTER_COUNT_LAYER_ID,
      type: 'symbol',
      source: POI_SOURCE_ID,
      filter: ['has', 'point_count'],
      layout: {
        'text-field': ['get', 'point_count_abbreviated'],
        'text-font': ['Noto Sans Bold'],
        'text-size': 13 * markerSize,
        'text-allow-overlap': true,
      },
      paint: {
        'text-color': '#07111c',
      },
    },
  ]

  for (const layer of layers) {
    if (!map.getLayer(layer.id)) map.addLayer(layer)
  }

  // Si el tamaño cambió con las capas ya creadas, actualizamos sin recrearlas.
  map.setLayoutProperty(POI_POINT_LAYER_ID, 'icon-size', iconSize)
  map.setPaintProperty(
    POI_SELECTED_LAYER_ID,
    'circle-radius',
    19 * markerSize,
  )
  map.setPaintProperty(
    POI_CLUSTER_LAYER_ID,
    'circle-radius',
    clusterRadiusExpression(markerSize),
  )
  map.setLayoutProperty(
    POI_CLUSTER_COUNT_LAYER_ID,
    'text-size',
    13 * markerSize,
  )
}

export function POILayer() {
  const { map, setSelectedPoint } = useMap()
  const { resolvedMapStyle: mapStyle, markerSize } = useMapPreferences()
  const { pois, categories, selectedPOI, setSelectedPOI, profile } = usePOI()

  useEffect(() => {
    if (!map) return

    const baseIconSize = profile === 'high' ? 0.95 : 0.82
    const iconSize =
      (baseIconSize * markerSize * POI_BASE_IMAGE_SIZE) / POI_IMAGE_SIZE
    const data = buildFeatureCollection(pois, categories, selectedPOI?.id ?? null)

    const apply = () => {
      try {
        ensureIcons(map, categories)

        let source = map.getSource(POI_SOURCE_ID) as GeoJSONSource | undefined
        if (!source) {
          map.addSource(POI_SOURCE_ID, {
            type: 'geojson',
            data,
            ...POI_CLUSTER_OPTIONS,
          })
          source = map.getSource(POI_SOURCE_ID) as GeoJSONSource
        } else {
          source.setData(data)
        }

        addLayers(map, iconSize, markerSize)
      } catch {
        // El estilo todavía se está cargando; style.load vuelve a intentarlo.
      }
    }

    apply()
    map.on('style.load', apply)

    return () => {
      map.off('style.load', apply)
    }
  }, [map, mapStyle, markerSize, pois, categories, selectedPOI, profile])

  useEffect(() => {
    if (!map) return

    const onClusterClick = async (event: MapLayerMouseEvent) => {
      setSelectedPOI(null)
      const feature = event.features?.[0]
      const clusterId = feature?.properties?.cluster_id
      const coordinates = feature?.geometry
      if (
        typeof clusterId !== 'number' ||
        !coordinates ||
        coordinates.type !== 'Point'
      ) {
        return
      }

      const source = map.getSource(POI_SOURCE_ID) as GeoJSONSource | undefined
      if (!source) return

      try {
        const expansionZoom = await source.getClusterExpansionZoom(clusterId)
        map.easeTo({
          center: coordinates.coordinates as [number, number],
          zoom: Math.min(expansionZoom + 0.2, 18),
          duration: profile === 'low' ? 0 : 500,
        })
      } catch {
        // Si el grupo cambió mientras se abría, no hacemos nada.
      }
    }

    const onPointClick = (event: MapLayerMouseEvent) => {
      const id = event.features?.[0]?.properties?.id
      const poi = pois.find((item) => item.id === id)
      if (!poi) return
      setSelectedPOI(poi)
      setSelectedPoint(null)
    }

    const onBackgroundClick = (event: MapLayerMouseEvent) => {
      let hits = 0
      try {
        hits = map.queryRenderedFeatures(event.point, {
          layers: POI_CLICKABLE_LAYERS.filter((layer) => map.getLayer(layer)),
        }).length
      } catch {
        hits = 0
      }
      if (hits === 0) setSelectedPOI(null)
    }

    const onEnter = () => {
      map.getCanvas().style.cursor = 'pointer'
    }
    const onLeave = () => {
      map.getCanvas().style.cursor = ''
    }

    map.on('click', POI_CLUSTER_LAYER_ID, onClusterClick)
    map.on('click', POI_POINT_LAYER_ID, onPointClick)
    map.on('click', onBackgroundClick)
    map.on('mouseenter', POI_CLUSTER_LAYER_ID, onEnter)
    map.on('mouseleave', POI_CLUSTER_LAYER_ID, onLeave)
    map.on('mouseenter', POI_POINT_LAYER_ID, onEnter)
    map.on('mouseleave', POI_POINT_LAYER_ID, onLeave)

    return () => {
      map.off('click', POI_CLUSTER_LAYER_ID, onClusterClick)
      map.off('click', POI_POINT_LAYER_ID, onPointClick)
      map.off('click', onBackgroundClick)
      map.off('mouseenter', POI_CLUSTER_LAYER_ID, onEnter)
      map.off('mouseleave', POI_CLUSTER_LAYER_ID, onLeave)
      map.off('mouseenter', POI_POINT_LAYER_ID, onEnter)
      map.off('mouseleave', POI_POINT_LAYER_ID, onLeave)
    }
  }, [map, pois, profile, setSelectedPOI, setSelectedPoint])

  return null
}
