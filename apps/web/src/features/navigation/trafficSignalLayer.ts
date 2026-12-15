import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl'
import type { TrafficSignal } from './trafficSignals'

export const TRAFFIC_SIGNALS_SOURCE_ID = 'nortia-route-traffic-signals'
export const TRAFFIC_SIGNALS_LAYER_ID = 'nortia-route-traffic-signals-layer'
export const TRAFFIC_SIGNAL_IMAGE_ID = 'nortia-traffic-signal-3d'

const EMPTY_DATA = {
  type: 'FeatureCollection' as const,
  features: [],
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + width - radius, y)
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius)
  ctx.lineTo(x + width, y + height - radius)
  ctx.quadraticCurveTo(
    x + width,
    y + height,
    x + width - radius,
    y + height,
  )
  ctx.lineTo(x + radius, y + height)
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

function createTrafficSignalImage(): ImageData | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  // Poste.
  ctx.fillStyle = '#8ea3b7'
  ctx.fillRect(30, 92, 4, 32)
  ctx.fillStyle = '#5c7186'
  ctx.beginPath()
  ctx.ellipse(32, 123, 10, 3, 0, 0, Math.PI * 2)
  ctx.fill()

  // Carcasa con marco amarillo de acción.
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'
  ctx.shadowBlur = 8
  ctx.shadowOffsetY = 3
  ctx.fillStyle = '#0b1622'
  roundedRect(ctx, 12, 4, 40, 92, 10)
  ctx.fill()
  ctx.restore()

  ctx.strokeStyle = '#f2c200'
  ctx.lineWidth = 3
  roundedRect(ctx, 13.5, 5.5, 37, 89, 9)
  ctx.stroke()

  ctx.fillStyle = '#111f2e'
  roundedRect(ctx, 19, 12, 26, 76, 6)
  ctx.fill()

  const lights: Array<[number, string, string]> = [
    [30, '#ff4d57', '#7a1b22'],
    [50, '#ffd24a', '#7a5d14'],
    [70, '#43d17a', '#155c34'],
  ]
  for (const [y, color, rim] of lights) {
    ctx.beginPath()
    ctx.arc(32, y, 8.2, 0, Math.PI * 2)
    ctx.fillStyle = rim
    ctx.fill()
    ctx.beginPath()
    ctx.arc(32, y, 6.4, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
    ctx.beginPath()
    ctx.arc(30, y - 2, 2, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)'
    ctx.fill()
  }

  return ctx.getImageData(0, 0, 64, 128)
}

function ensureTrafficSignalLayers(map: MapLibreMap) {
  if (!map.hasImage(TRAFFIC_SIGNAL_IMAGE_ID)) {
    const image = createTrafficSignalImage()
    if (image) {
      try {
        map.addImage(TRAFFIC_SIGNAL_IMAGE_ID, image)
      } catch {
        // Si otra capa ya lo agregó, seguimos.
      }
    }
  }

  if (!map.getSource(TRAFFIC_SIGNALS_SOURCE_ID)) {
    map.addSource(TRAFFIC_SIGNALS_SOURCE_ID, {
      type: 'geojson',
      data: EMPTY_DATA,
    })
  }

  if (!map.getLayer(TRAFFIC_SIGNALS_LAYER_ID)) {
    map.addLayer({
      id: TRAFFIC_SIGNALS_LAYER_ID,
      type: 'symbol',
      source: TRAFFIC_SIGNALS_SOURCE_ID,
      layout: {
        'icon-image': TRAFFIC_SIGNAL_IMAGE_ID,
        'icon-size': [
          'interpolate',
          ['linear'],
          ['zoom'],
          15,
          0.42,
          17,
          0.52,
          18.5,
          0.62,
          20,
          0.78,
        ],
        'icon-anchor': 'bottom',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    })
  }
}

export function applyTrafficSignalLayer(
  map: MapLibreMap,
  signals: TrafficSignal[],
  visible: boolean,
) {
  if (!visible && !map.getSource(TRAFFIC_SIGNALS_SOURCE_ID)) return

  ensureTrafficSignalLayers(map)

  const source = map.getSource(TRAFFIC_SIGNALS_SOURCE_ID) as
    | GeoJSONSource
    | undefined
  const data = {
    type: 'FeatureCollection' as const,
    features: visible
      ? signals.map((signal) => ({
          type: 'Feature' as const,
          geometry: {
            type: 'Point' as const,
            coordinates: [signal.lng, signal.lat] as [number, number],
          },
          properties: { id: signal.id },
        }))
      : [],
  }

  source?.setData(data)
  map.setLayoutProperty(
    TRAFFIC_SIGNALS_LAYER_ID,
    'visibility',
    visible ? 'visible' : 'none',
  )
}
