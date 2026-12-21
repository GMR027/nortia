import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Map as MapLibreMap, Marker, setWorkerUrl } from 'maplibre-gl'
import type { MapMouseEvent, StyleSpecification } from 'maplibre-gl'
import mercedesStyle from './styles/mercedes2013.json'
import darkStyle from './styles/dark.json'
import satelliteStyle from './styles/satellite.json'
import { INITIAL_VIEW } from '../../map/config'
import { offlineStyleFor } from '../offline/styles'
import { setOfflineDebugStyle } from '../offline/protocol'
import { useOnlineStatus } from '../offline/useOnlineStatus'
import { SAVED_PLACE_LAYER_ID } from '../places/mapIcons'
import { POI_CLICKABLE_LAYERS } from '../pois/layerIds'
import { TRACK_CLICKABLE_LAYERS } from '../tracks/mapLayerIds'
import { useMap } from './MapContext'
import { applyImmersive3DStyle } from './immersiveStyle'
import { useImmersive3D } from './useImmersive3D'
import {
  applyMapColorProfile,
  mapColorProfileKey,
  type MapColorProfile,
} from './mapStyleProfiles'
import { MAPLIBRE_WORKER_URL } from './maplibreWorker'
import {
  useMapPreferences,
  type MapStyleName,
} from './MapPreferencesContext'

setWorkerUrl(MAPLIBRE_WORKER_URL)

const styles: Record<MapStyleName, StyleSpecification> = {
  mercedes: mercedesStyle as unknown as StyleSpecification,
  dark: darkStyle as unknown as StyleSpecification,
  satellite: satelliteStyle as unknown as StyleSpecification,
}

type VisualPreferences = {
  mapStyle: MapStyleName
  colorProfile: MapColorProfile | null
  hillshade: boolean
  is3D: boolean
  immersive3D: boolean
}

function profileStyleKey(
  mapStyle: MapStyleName,
  online: boolean,
  colorProfile: MapColorProfile | null,
): string {
  return `${mapStyle}:${online ? 'online' : 'offline'}:${mapColorProfileKey(colorProfile)}`
}

function buildStyle(
  mapStyle: MapStyleName,
  online: boolean,
  colorProfile: MapColorProfile | null,
) {
  const base = online ? styles[mapStyle] : offlineStyleFor(mapStyle)
  return applyMapColorProfile(base, colorProfile)
}

function applyPreferences(map: MapLibreMap, preferences: VisualPreferences) {
  try {
    map.easeTo({
      pitch: preferences.is3D
        ? preferences.immersive3D
          ? 58
          : 55
        : 0,
      duration: 550,
    })
  } catch {
    // La cámara puede estar inicializándose.
  }

  applyImmersive3DStyle(
    map,
    preferences.mapStyle,
    preferences.immersive3D,
    preferences.colorProfile,
  )

  try {
    if (map.getLayer('topographic-hillshade')) {
      map.setLayoutProperty(
        'topographic-hillshade',
        'visibility',
        preferences.hillshade ? 'visible' : 'none',
      )
    }
  } catch {
    // El estilo puede estar cargando; se reintenta en style.load.
  }

  try {
    if (map.getSource('terrain')) {
      // El satélite no tiene capa vectorial de agua que cubra los bordes del
      // DEM; con terreno, la costa se levanta como muros grises sobre el mar.
      const terrainEnabled =
        preferences.is3D && preferences.mapStyle !== 'satellite'
      map.setTerrain(
        terrainEnabled
          ? {
              source: 'terrain',
              exaggeration: preferences.immersive3D ? 1.3 : 1.15,
            }
          : null,
      )
    }
  } catch {
    // El relieve puede tardar en estar disponible; la inclinación ya se aplicó.
  }
}

export function MapView() {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markerRef = useRef<Marker | null>(null)
  const appliedStyleRef = useRef<string | null>(null)
  const preferencesRef = useRef<VisualPreferences | null>(null)
  const online = useOnlineStatus()
  const onlineRef = useRef(online)
  const { setMap, selectedPoint, setSelectedPoint, clickInterceptorRef } =
    useMap()
  const {
    resolvedMapStyle: mapStyle,
    activeColorProfile,
    hillshade,
    is3D,
  } = useMapPreferences()
  const { enabled: immersive3D } = useImmersive3D()
  const { t } = useTranslation('map')

  preferencesRef.current = {
    mapStyle,
    colorProfile: activeColorProfile,
    hillshade,
    is3D,
    immersive3D,
  }
  onlineRef.current = online

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const initialPreferences = preferencesRef.current ?? {
      mapStyle: 'mercedes' as MapStyleName,
      colorProfile: null,
      hillshade: false,
      is3D: false,
      immersive3D: false,
    }

    const initialOnline = onlineRef.current
    const map = new MapLibreMap({
      container,
      style: buildStyle(
        initialPreferences.mapStyle,
        initialOnline,
        initialPreferences.colorProfile,
      ),
      center: INITIAL_VIEW.center,
      zoom: INITIAL_VIEW.zoom,
      attributionControl: false,
      fadeDuration: 0,
      maxPitch: 60,
      dragRotate: true,
      pitchWithRotate: true,
    })

    mapRef.current = map
    appliedStyleRef.current = profileStyleKey(
      initialPreferences.mapStyle,
      initialOnline,
      initialPreferences.colorProfile,
    )
    setOfflineDebugStyle(!initialOnline)
    setMap(map)

    // Solo en desarrollo: las pruebas revisan grupos y zoom desde aquí.
    if (import.meta.env.DEV) {
      ;(window as unknown as { __nortiaMap?: MapLibreMap }).__nortiaMap = map
    }

    const onClick = (event: MapMouseEvent) => {
      const intercepted = clickInterceptorRef.current?.({
        longitude: event.lngLat.lng,
        latitude: event.lngLat.lat,
      })

      if (intercepted) return

      try {
        const layers = [
          ...POI_CLICKABLE_LAYERS,
          SAVED_PLACE_LAYER_ID,
          ...TRACK_CLICKABLE_LAYERS,
        ].filter((layer) => map.getLayer(layer))
        if (
          layers.length > 0 &&
          map.queryRenderedFeatures(event.point, { layers }).length > 0
        ) {
          return
        }
      } catch {
        // El estilo puede estar cambiando; seguimos con el punto normal.
      }

      setSelectedPoint({
        longitude: event.lngLat.lng,
        latitude: event.lngLat.lat,
      })
    }

    const onStyleLoad = () => {
      if (preferencesRef.current) applyPreferences(map, preferencesRef.current)
    }

    map.on('click', onClick)
    map.on('style.load', onStyleLoad)

    return () => {
      markerRef.current?.remove()
      markerRef.current = null
      map.off('click', onClick)
      map.off('style.load', onStyleLoad)
      if (import.meta.env.DEV) {
        ;(window as unknown as { __nortiaMap?: MapLibreMap }).__nortiaMap = undefined
      }
      map.remove()
      mapRef.current = null
      setMap(null)
    }
  }, [clickInterceptorRef, setMap, setSelectedPoint])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    const key = profileStyleKey(mapStyle, online, activeColorProfile)
    if (appliedStyleRef.current === key) return

    appliedStyleRef.current = key
    setOfflineDebugStyle(!online)
    map.setStyle(buildStyle(mapStyle, online, activeColorProfile), {
      diff: false,
    })
  }, [activeColorProfile, mapStyle, online])

  useEffect(() => {
    if (!mapRef.current) return
    applyPreferences(mapRef.current, {
      mapStyle,
      colorProfile: activeColorProfile,
      hillshade,
      is3D,
      immersive3D,
    })
  }, [activeColorProfile, hillshade, immersive3D, is3D, mapStyle])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    markerRef.current?.remove()
    markerRef.current = null

    if (!selectedPoint) return

    const element = document.createElement('div')
    element.setAttribute('aria-hidden', 'true')
    element.style.width = '18px'
    element.style.height = '18px'
    element.style.borderRadius = '9999px'
    element.style.background = '#f2c200'
    element.style.border = '4px solid #ffffff'
    element.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.35)'

    markerRef.current = new Marker({ element })
      .setLngLat([selectedPoint.longitude, selectedPoint.latitude])
      .addTo(map)

    return () => {
      markerRef.current?.remove()
      markerRef.current = null
    }
  }, [selectedPoint])

  return (
    <div
      className="absolute inset-0"
      data-testid="map-view"
      data-immersive-3d={immersive3D ? 'true' : 'false'}
    >
      <div
        ref={containerRef}
        className="h-full w-full"
        role="application"
        aria-label={t('ariaLabel', { city: INITIAL_VIEW.city })}
      />
    </div>
  )
}
