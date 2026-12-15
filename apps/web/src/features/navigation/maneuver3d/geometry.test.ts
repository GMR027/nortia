import { describe, expect, it } from 'vitest'
import {
  boundsOfPoints,
  buildExtrudedPolygonMeshData,
  buildFlatPolygonMeshData,
  buildRibbonMeshData,
  clipPolylineToBounds,
  dashedPolylineQuads,
  offsetPolyline,
  pointDistance,
  polygonArea,
  smoothPolyline,
  triangulateRings,
} from './geometry'
import type { LocalPoint } from './types'

const square: LocalPoint[] = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
]

describe('geometría 3D de maniobra', () => {
  it('suaviza polilíneas y conserva los extremos', () => {
    const line: LocalPoint[] = [
      { x: 0, y: 0 },
      { x: 0, y: 20 },
      { x: 20, y: 20 },
    ]
    const smoothed = smoothPolyline(line, 2)
    expect(smoothed.length).toBeGreaterThan(line.length)
    expect(pointDistance(smoothed[0], line[0])).toBeLessThan(0.001)
    expect(pointDistance(smoothed.at(-1)!, line.at(-1)!)).toBeLessThan(0.001)
  })

  it('desplaza una polilínea medio ancho a cada lado', () => {
    const line: LocalPoint[] = [
      { x: 0, y: 0 },
      { x: 0, y: 20 },
    ]
    const { left, right } = offsetPolyline(line, 3)
    expect(left[0].x).toBeCloseTo(-3, 5)
    expect(right[0].x).toBeCloseTo(3, 5)
    expect(left[1].y).toBeCloseTo(20, 5)
  })

  it('genera techo y laterales de una cinta', () => {
    const line: LocalPoint[] = [
      { x: 0, y: 0 },
      { x: 0, y: 20 },
    ]
    const mesh = buildRibbonMeshData(line, 3, 1, 0.5)
    // 1 segmento -> techo con 2 triángulos (18 números) y 4 paredes.
    expect(mesh.top.positions.length).toBe(18)
    expect(mesh.sides.positions.length).toBeGreaterThan(0)
    // El techo debe mirar hacia +Y (winding antihorario visto desde arriba).
    const yValues = mesh.top.positions.filter((_, index) => index % 3 === 1)
    expect(yValues.every((value) => value === 1)).toBe(true)
  })

  it('genera cuerdas discontinuas y recorta fuera del cuadro', () => {
    const line: LocalPoint[] = [
      { x: -50, y: 0 },
      { x: 50, y: 0 },
    ]
    const dashes = dashedPolylineQuads(line, {
      dashLength: 3,
      gapLength: 2,
      halfWidth: 0.2,
      height: 0.5,
    })
    expect(dashes.positions.length).toBeGreaterThan(0)
    const clipped = clipPolylineToBounds(line, {
      minX: -20,
      maxX: 20,
      minY: -10,
      maxY: 10,
    })
    expect(clipped).toHaveLength(1)
    expect(clipped[0][0].x).toBeCloseTo(-20, 5)
    expect(clipped[0].at(-1)!.x).toBeCloseTo(20, 5)
  })

  it('triangula y extruye polígonos con huecos', () => {
    expect(Math.abs(polygonArea(square))).toBe(100)
    expect(triangulateRings([square])).toHaveLength(2)
    const flat = buildFlatPolygonMeshData([square], 2)
    expect(flat.positions.length).toBe(18)
    const extruded = buildExtrudedPolygonMeshData([square], 0, 12)
    expect(extruded.top.positions.length).toBe(18)
    expect(extruded.sides.positions.length).toBeGreaterThan(0)
    const bounds = boundsOfPoints(square)
    expect(bounds).toEqual({ minX: 0, maxX: 10, minY: 0, maxY: 10 })

    const withHole = [
      square,
      [
        { x: 3, y: 3 },
        { x: 3, y: 7 },
        { x: 7, y: 7 },
        { x: 7, y: 3 },
      ],
    ]
    const holed = buildFlatPolygonMeshData(withHole, 0)
    expect(holed.positions.length).toBeGreaterThan(flat.positions.length)
  })
})
