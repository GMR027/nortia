import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import type { AddLayerObject, GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl'
import { useMap } from '../map/MapContext'
import { useMapPreferences } from '../map/MapPreferencesContext'
import {
  createSavedPlaceIcon,
  SAVED_PLACE_LAYER_ID,
  SAVED_PLACE_SOURCE_ID,
  type SavedPlaceMarkerVariant,
} from './mapIcons'
import { useOfflinePlaces } from './OfflinePlacesContext'
import { useSavedPlaces } from './hooks'

const variants: SavedPlaceMarkerVariant[] = ['favorite', 'normal', 'pending']
// Se rasteriza al doble para que el marcador se vea nítido al escala 2.0×.
const SAVED_PLACE_IMAGE_SIZE = 72
const SAVED_PLACE_BASE_SIZE = 36

function iconLayoutSize(markerSize: number): number {
  return (markerSize * SAVED_PLACE_BASE_SIZE) / SAVED_PLACE_IMAGE_SIZE
}

function ensureIcons(map: MapLibreMap) {
  for (const variant of variants) {
    const id = `saved-place-${variant}`
    if (map.hasImage(id)) continue

    const image = new Image(SAVED_PLACE_IMAGE_SIZE, SAVED_PLACE_IMAGE_SIZE)
    image.onload = () => {
      try {
        if (!map.hasImage(id)) map.addImage(id, image)
      } catch {
        // El estilo cambió mientras cargaba; style.load lo reintenta.
      }
    }
    image.src = createSavedPlaceIcon(variant, SAVED_PLACE_IMAGE_SIZE)
  }
}

function addLayer(map: MapLibreMap, markerSize: number) {
  const iconSize = iconLayoutSize(markerSize)

  if (map.getLayer(SAVED_PLACE_LAYER_ID)) {
    map.setLayoutProperty(SAVED_PLACE_LAYER_ID, 'icon-size', iconSize)
    return
  }

  const layer: AddLayerObject = {
    id: SAVED_PLACE_LAYER_ID,
    type: 'symbol',
    source: SAVED_PLACE_SOURCE_ID,
    layout: {
      'icon-image': ['concat', 'saved-place-', ['get', 'variant']],
      'icon-size': iconSize,
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  }

  map.addLayer(layer)
}

export function SavedPlacesLayer() {
  const { map } = useMap()
  const { resolvedMapStyle: mapStyle, markerSize } = useMapPreferences()
  const { data: places = [] } = useSavedPlaces()
  const { drafts } = useOfflinePlaces()
  const navigate = useNavigate()

  useEffect(() => {
    if (!map) return

    const serverIds = new Set(places.map((place) => place.id))
    const pendingIds = new Set(
      drafts.filter((draft) => serverIds.has(draft.id)).map((draft) => draft.id),
    )

    const features = [
      ...places.map((place) => {
        const pending = pendingIds.has(place.id)
        return {
          type: 'Feature' as const,
          geometry: {
            type: 'Point' as const,
            coordinates: [place.longitude, place.latitude],
          },
          properties: {
            id: place.id,
            local: false,
            variant: pending
              ? ('pending' as const)
              : place.is_favorite
                ? ('favorite' as const)
                : ('normal' as const),
          },
        }
      }),
      ...drafts
        .filter((draft) => !serverIds.has(draft.id))
        .map((draft) => ({
          type: 'Feature' as const,
          geometry: {
            type: 'Point' as const,
            coordinates: [
              draft.payload.longitude,
              draft.payload.latitude,
            ],
          },
          properties: {
            id: draft.id,
            local: true,
            variant: 'pending' as const,
          },
        })),
    ]

    const data = {
      type: 'FeatureCollection' as const,
      features,
    }

    const apply = () => {
      try {
        ensureIcons(map)

        let source = map.getSource(SAVED_PLACE_SOURCE_ID) as
          | GeoJSONSource
          | undefined
        if (!source) {
          map.addSource(SAVED_PLACE_SOURCE_ID, {
            type: 'geojson',
            data,
          })
          source = map.getSource(SAVED_PLACE_SOURCE_ID) as GeoJSONSource
        } else {
          source.setData(data)
        }

        addLayer(map, markerSize)
      } catch {
        // El estilo todavía se está cargando; style.load vuelve a intentarlo.
      }
    }

    apply()
    map.on('style.load', apply)

    return () => {
      map.off('style.load', apply)
    }
  }, [drafts, map, mapStyle, markerSize, places])

  useEffect(() => {
    if (!map) return

    const onClick = (event: { features?: Array<{ properties?: Record<string, unknown> }> }) => {
      const feature = event.features?.[0]?.properties
      const id = feature?.id
      if (typeof id !== 'string') return
      navigate(feature?.local === true ? '/places' : `/places/${id}`)
    }

    const onEnter = () => {
      map.getCanvas().style.cursor = 'pointer'
    }
    const onLeave = () => {
      map.getCanvas().style.cursor = ''
    }

    map.on('click', SAVED_PLACE_LAYER_ID, onClick)
    map.on('mouseenter', SAVED_PLACE_LAYER_ID, onEnter)
    map.on('mouseleave', SAVED_PLACE_LAYER_ID, onLeave)

    return () => {
      map.off('click', SAVED_PLACE_LAYER_ID, onClick)
      map.off('mouseenter', SAVED_PLACE_LAYER_ID, onEnter)
      map.off('mouseleave', SAVED_PLACE_LAYER_ID, onLeave)
    }
  }, [map, navigate])

  return null
}
