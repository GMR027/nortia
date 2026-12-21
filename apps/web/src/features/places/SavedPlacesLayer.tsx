import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { AddLayerObject, GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl'
import { useMap } from '../map/MapContext'
import { useMapPreferences } from '../map/MapPreferencesContext'
import { poiMarkerColorsFor } from '../map/mapStyleProfiles'
import {
  createSavedPlaceIcon,
  createSavedPlaceImageIcon,
  savedPlaceIconId,
  SAVED_PLACE_LAYER_ID,
  SAVED_PLACE_SOURCE_ID,
  type SavedPlaceIconColors,
  type SavedPlaceMarkerVariant,
} from './mapIcons'
import { useMarkerImageBlobUrls, usePlaceCategories } from './markerCategories'
import { useOfflinePlaces } from './OfflinePlacesContext'
import { useSavedPlaces } from './hooks'
import type { POICategory } from '../pois/types'

const variants: SavedPlaceMarkerVariant[] = ['favorite', 'normal', 'pending']
// Se rasteriza al doble para que el marcador se vea nítido al escala 2.0×.
const SAVED_PLACE_IMAGE_SIZE = 72
const SAVED_PLACE_BASE_SIZE = 36

function iconLayoutSize(markerSize: number): number {
  return (markerSize * SAVED_PLACE_BASE_SIZE) / SAVED_PLACE_IMAGE_SIZE
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image(SAVED_PLACE_IMAGE_SIZE, SAVED_PLACE_IMAGE_SIZE)
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('image_load'))
    image.src = source
  })
}

function ensureIcon(
  map: MapLibreMap,
  id: string,
  source: string,
  signature: string,
  signatures: Map<string, string>,
) {
  if (map.hasImage(id) && signatures.get(id) === signature) return

  const image = new Image(SAVED_PLACE_IMAGE_SIZE, SAVED_PLACE_IMAGE_SIZE)
  image.onload = () => {
    try {
      if (map.hasImage(id)) {
        map.updateImage(id, image)
      } else {
        map.addImage(id, image)
      }
      signatures.set(id, signature)
    } catch {
      // El estilo cambió mientras cargaba; style.load lo reintenta.
    }
  }
  image.src = source
}

function addLayer(map: MapLibreMap, markerSize: number) {
  const iconSize = iconLayoutSize(markerSize)

  if (map.getLayer(SAVED_PLACE_LAYER_ID)) {
    map.setLayoutProperty(SAVED_PLACE_LAYER_ID, 'icon-size', iconSize)
    map.setLayoutProperty(SAVED_PLACE_LAYER_ID, 'icon-image', [
      'get',
      'imageId',
    ])
    return
  }

  const layer: AddLayerObject = {
    id: SAVED_PLACE_LAYER_ID,
    type: 'symbol',
    source: SAVED_PLACE_SOURCE_ID,
    layout: {
      'icon-image': ['get', 'imageId'],
      'icon-size': iconSize,
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  }

  map.addLayer(layer)
}

function categoryKey(category: POICategory | null | undefined): string | null {
  if (!category) return null
  return category.id ?? category.slug
}

export function SavedPlacesLayer() {
  const { map } = useMap()
  const {
    resolvedMapStyle: mapStyle,
    markerSize,
    activeColorProfile,
  } = useMapPreferences()
  const { data: places = [] } = useSavedPlaces()
  const { drafts } = useOfflinePlaces()
  const { categories } = usePlaceCategories()
  const navigate = useNavigate()
  const markerColors = useMemo(
    () => poiMarkerColorsFor(activeColorProfile),
    [activeColorProfile],
  )
  const colorSignature = `${markerColors.background}|${markerColors.border}|${markerColors.icon}`

  const imagePaths = useMemo(
    () =>
      categories
        .map((category) => category.image_path)
        .filter((path): path is string => Boolean(path)),
    [categories],
  )
  const blobUrls = useMarkerImageBlobUrls(imagePaths)
  const [imageRasters, setImageRasters] = useState<Record<string, string>>({})
  const signaturesRef = useRef<Map<string, string>>(new Map())

  useEffect(() => {
    let cancelled = false
    const entries = categories.filter(
      (category) => category.image_path && blobUrls[category.image_path],
    )

    if (!entries.length) {
      setImageRasters({})
      return
    }

    const run = async () => {
      const next: Record<string, string> = {}
      await Promise.all(
        entries.map(async (category) => {
          const key = categoryKey(category)
          const source = category.image_path
            ? blobUrls[category.image_path]
            : null
          if (!key || !source) return

          try {
            const image = await loadImage(source)
            if (cancelled) return
            for (const variant of variants) {
              const dataUrl = createSavedPlaceImageIcon(
                variant,
                image,
                SAVED_PLACE_IMAGE_SIZE,
                markerColors,
              )
              if (dataUrl) next[`${variant}:${key}`] = dataUrl
            }
          } catch {
            // Si la imagen no carga, se usa el icono integrado del marcador.
          }
        }),
      )
      if (!cancelled) setImageRasters(next)
    }

    void run()
    return () => {
      cancelled = true
    }
    // markerColors se controla con colorSignature para evitar bucles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blobUrls, categories, colorSignature])

  useEffect(() => {
    if (!map) return

    const serverIds = new Set(places.map((place) => place.id))
    const pendingIds = new Set(
      drafts.filter((draft) => serverIds.has(draft.id)).map((draft) => draft.id),
    )
    const categoryById = new Map(
      categories
        .filter((category) => category.id)
        .map((category) => [category.id as string, category]),
    )
    const categoryBySlug = new Map(
      categories.map((category) => [category.slug, category]),
    )

    const features = [
      ...places.map((place) => {
        const pending = pendingIds.has(place.id)
        const variant: SavedPlaceMarkerVariant = pending
          ? 'pending'
          : place.is_favorite
            ? 'favorite'
            : 'normal'
        const category =
          place.category ??
          (place.category_id ? (categoryById.get(place.category_id) ?? null) : null)
        return {
          type: 'Feature' as const,
          geometry: {
            type: 'Point' as const,
            coordinates: [place.longitude, place.latitude],
          },
          properties: {
            id: place.id,
            local: false,
            variant,
            imageId: savedPlaceIconId(variant, categoryKey(category)),
          },
        }
      }),
      ...drafts
        .filter((draft) => !serverIds.has(draft.id))
        .map((draft) => {
          const category =
            (draft.payload.category_id
              ? categoryById.get(draft.payload.category_id)
              : null) ??
            categoryBySlug.get(draft.payload.category_slug) ??
            null
          return {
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
              imageId: savedPlaceIconId('pending', categoryKey(category)),
            },
          }
        }),
    ]

    const data = {
      type: 'FeatureCollection' as const,
      features,
    }

    const desiredIcons = new Map<string, { src: string; signature: string }>()
    for (const variant of variants) {
      const id = savedPlaceIconId(variant)
      desiredIcons.set(id, {
        src: createSavedPlaceIcon(
          variant,
          SAVED_PLACE_IMAGE_SIZE,
          null,
          markerColors,
        ),
        signature: `default:${variant}:${colorSignature}`,
      })
    }
    for (const category of categories) {
      const key = categoryKey(category)
      if (!key) continue
      for (const variant of variants) {
        const id = savedPlaceIconId(variant, key)
        const raster = imageRasters[`${variant}:${key}`]
        if (raster) {
          desiredIcons.set(id, {
            src: raster,
            signature: raster,
          })
        } else {
          desiredIcons.set(id, {
            src: createSavedPlaceIcon(
              variant,
              SAVED_PLACE_IMAGE_SIZE,
              category.icon,
              markerColors as SavedPlaceIconColors,
            ),
            signature: `icon:${variant}:${key}:${category.icon}:${colorSignature}`,
          })
        }
      }
    }

    const apply = () => {
      try {
        for (const [id, icon] of desiredIcons) {
          ensureIcon(map, id, icon.src, icon.signature, signaturesRef.current)
        }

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
  }, [
    categories,
    colorSignature,
    drafts,
    imageRasters,
    map,
    mapStyle,
    markerColors,
    markerSize,
    places,
  ])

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
