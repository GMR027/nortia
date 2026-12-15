import {
  CanvasTexture,
  ClampToEdgeWrapping,
  LinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import type { ManeuverPalette } from './palette'

export type ManeuverTextures = {
  ground: CanvasTexture
  asphalt: CanvasTexture
  concrete: CanvasTexture
  wall: CanvasTexture
  water: CanvasTexture
  roof: CanvasTexture
  sky: CanvasTexture
  dispose: () => void
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

function hash2(x: number, y: number, seed: number): number {
  const value = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453
  return value - Math.floor(value)
}

function smoothNoise(
  x: number,
  y: number,
  seed: number,
  period: number,
): number {
  const px = x / period
  const py = y / period
  const x0 = Math.floor(px)
  const y0 = Math.floor(py)
  const tx = px - x0
  const ty = py - y0
  const sx = tx * tx * (3 - 2 * tx)
  const sy = ty * ty * (3 - 2 * ty)
  const a = hash2(x0, y0, seed)
  const b = hash2(x0 + 1, y0, seed)
  const c = hash2(x0, y0 + 1, seed)
  const d = hash2(x0 + 1, y0 + 1, seed)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}

function makeNoiseTexture(options: {
  size: number
  seed: number
  base: [number, number, number]
  variation: number
  speckle?: number
  speckleChance?: number
  grain?: number
  streaks?: number
}): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const { size } = options
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) return null
  const image = context.createImageData(size, size)
  const random = seededRandom(options.seed)
  const data = image.data
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const offset = (y * size + x) * 4
      const coarse =
        smoothNoise(x, y, options.seed, 18) * 0.55 +
        smoothNoise(x, y, options.seed + 3, 7) * 0.3 +
        smoothNoise(x, y, options.seed + 7, 2.5) * 0.15
      let delta = (coarse - 0.5) * 2 * options.variation
      if (options.grain) {
        delta += (random() - 0.5) * options.grain
      }
      if (options.speckle && random() < (options.speckleChance ?? 0.08)) {
        delta += (random() > 0.5 ? 1 : -1) * options.speckle
      }
      if (options.streaks) {
        delta -= Math.max(0, smoothNoise(x, y * 0.35, options.seed + 11, 9) - 0.62) * options.streaks
      }
      data[offset] = Math.max(
        0,
        Math.min(255, options.base[0] + delta),
      )
      data[offset + 1] = Math.max(
        0,
        Math.min(255, options.base[1] + delta),
      )
      data[offset + 2] = Math.max(
        0,
        Math.min(255, options.base[2] + delta),
      )
      data[offset + 3] = 255
    }
  }
  context.putImageData(image, 0, 0)
  return canvas
}

function makeWaterCanvas(size: number, seed: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) return null
  const image = context.createImageData(size, size)
  const data = image.data
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const offset = (y * size + x) * 4
      const wave =
        Math.sin((x / size) * Math.PI * 12 + smoothNoise(x, y, seed, 22) * 5) *
          0.5 +
        Math.sin((y / size) * Math.PI * 18 + smoothNoise(x, y, seed + 4, 15) * 4) *
          0.5
      const ripple = Math.max(0, wave) * 34 + smoothNoise(x, y, seed + 8, 5) * 22
      data[offset] = 210 + ripple * 0.55
      data[offset + 1] = 222 + ripple * 0.5
      data[offset + 2] = 232 + ripple * 0.4
      data[offset + 3] = 255
    }
  }
  context.putImageData(image, 0, 0)
  return canvas
}

function makeSkyCanvas(palette: ManeuverPalette): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const width = 1024
  const height = 512
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return null

  // La esfera usa la parte superior para el cenit y v=0.5 para el horizonte.
  const gradient = context.createLinearGradient(0, 0, 0, height)
  gradient.addColorStop(0, palette.skyTop)
  gradient.addColorStop(0.28, palette.skyTop)
  gradient.addColorStop(0.4, '#4781c3')
  gradient.addColorStop(0.45, '#5f97d3')
  gradient.addColorStop(0.475, '#7fb0df')
  gradient.addColorStop(0.492, '#a6cae8')
  gradient.addColorStop(0.503, palette.skyHorizon)
  gradient.addColorStop(0.54, '#c4d6e0')
  gradient.addColorStop(1, '#9fb2bb')
  context.fillStyle = gradient
  context.fillRect(0, 0, width, height)

  // Nubes suaves cerca del horizonte, estilo día claro.
  const random = seededRandom(41)
  context.globalCompositeOperation = 'source-over'
  for (let index = 0; index < 34; index += 1) {
    const nearHorizon = index >= 24
    const cx = random() * width
    const cy = height * (nearHorizon ? 0.445 + random() * 0.025 : 0.355 + random() * 0.085)
    const cloudWidth = nearHorizon ? 45 + random() * 80 : 60 + random() * 130
    const cloudHeight = nearHorizon ? 3 + random() * 4 : 6 + random() * 11
    const puffs = 4 + Math.floor(random() * 5)
    const alpha = nearHorizon ? 0.14 + random() * 0.1 : 0.3 + random() * 0.22
    for (let puff = 0; puff < puffs; puff += 1) {
      const px = cx + (puff - puffs / 2) * cloudWidth * 0.27
      const py = cy + (random() - 0.5) * cloudHeight * 0.8
      const rx = cloudWidth * (0.26 + random() * 0.28)
      const ry = cloudHeight * (0.55 + random() * 0.55)
      const cloud = context.createRadialGradient(px, py, 0, px, py, rx)
      cloud.addColorStop(0, `rgba(255,255,255,${alpha})`)
      cloud.addColorStop(0.55, `rgba(248,251,255,${alpha * 0.5})`)
      cloud.addColorStop(1, 'rgba(255,255,255,0)')
      context.save()
      context.translate(px, py)
      context.scale(1, ry / rx)
      context.translate(-px, -py)
      context.fillStyle = cloud
      context.beginPath()
      context.arc(px, py, rx, 0, Math.PI * 2)
      context.fill()
      context.restore()
    }
  }
  return canvas
}

function toTexture(
  canvas: HTMLCanvasElement | null,
  repeat: boolean,
): CanvasTexture | null {
  if (!canvas) return null
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = repeat ? RepeatWrapping : ClampToEdgeWrapping
  texture.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping
  texture.minFilter = LinearFilter
  texture.magFilter = LinearFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return texture
}

/**
 * Texturas procedurales ligeras (sin binarios externos). La estructura queda
 * lista para sustituirlas por PBR CC0 de Poly Haven/ambientCG si se empaqueta
 * un asset pack en el futuro.
 */
export function createManeuverTextures(
  palette: ManeuverPalette,
): ManeuverTextures | null {
  if (typeof document === 'undefined') return null
  const ground = toTexture(
    makeNoiseTexture({
      size: 256,
      seed: 11,
      base: [246, 250, 242],
      variation: 18,
      speckle: 16,
      speckleChance: 0.16,
      grain: 16,
      streaks: 10,
    }),
    true,
  )
  const asphalt = toTexture(
    makeNoiseTexture({
      size: 256,
      seed: 23,
      base: [232, 232, 230],
      variation: 16,
      speckle: 18,
      speckleChance: 0.22,
      grain: 20,
    }),
    true,
  )
  const concrete = toTexture(
    makeNoiseTexture({
      size: 256,
      seed: 31,
      base: [246, 245, 240],
      variation: 12,
      speckle: 8,
      speckleChance: 0.06,
      grain: 10,
      streaks: 20,
    }),
    true,
  )
  const wall = toTexture(
    makeNoiseTexture({
      size: 256,
      seed: 47,
      base: [250, 249, 245],
      variation: 8,
      speckle: 4,
      speckleChance: 0.03,
      grain: 7,
      streaks: 16,
    }),
    true,
  )
  const roof = toTexture(
    makeNoiseTexture({
      size: 256,
      seed: 53,
      base: [244, 242, 238],
      variation: 14,
      speckle: 16,
      speckleChance: 0.12,
      grain: 14,
    }),
    true,
  )
  const water = toTexture(makeWaterCanvas(256, 73), true)
  const sky = toTexture(makeSkyCanvas(palette), false)
  const textures = [ground, asphalt, concrete, wall, roof, water, sky].filter(
    (texture): texture is CanvasTexture => Boolean(texture),
  )
  if (!ground || !asphalt || !concrete || !wall || !roof || !water || !sky) {
    for (const texture of textures) texture.dispose()
    return null
  }
  return {
    ground,
    asphalt,
    concrete,
    wall,
    water,
    roof,
    sky,
    dispose: () => {
      for (const texture of textures) texture.dispose()
    },
  }
}
