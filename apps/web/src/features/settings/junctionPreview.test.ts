import { describe, expect, it } from 'vitest'
import {
  buildJunctionPreviewCandidate,
  JUNCTION_PREVIEW_ROUTE_END,
  JUNCTION_PREVIEW_ROUTE_START,
  junctionPreviewMarkerPoint,
} from './junctionPreview'

describe('vista previa de maniobra', () => {
  it('crea una glorieta de muestra con la distancia indicada', () => {
    const candidate = buildJunctionPreviewCandidate(
      'Gira a la derecha en el Malecón.',
      200,
    )

    expect(candidate).toMatchObject({
      kind: 'roundabout',
      distance: 200,
      distanceMode: 'ahead',
      direction: 'right',
      roundaboutExit: 2,
      instruction: 'Gira a la derecha en el Malecón.',
    })
  })

  it('no deja distancias negativas', () => {
    expect(
      buildJunctionPreviewCandidate('Gira a la derecha.', -40).distance,
    ).toBe(0)
  })

  it('mueve el marcador por la ruta y lo mantiene dentro del mapa', () => {
    expect(junctionPreviewMarkerPoint(0)).toEqual(JUNCTION_PREVIEW_ROUTE_START)
    expect(junctionPreviewMarkerPoint(1)).toEqual(JUNCTION_PREVIEW_ROUTE_END)

    for (const progress of [-1, 0.25, 0.5, 0.75, 2]) {
      const point = junctionPreviewMarkerPoint(progress)
      expect(point.x).toBeGreaterThanOrEqual(0)
      expect(point.x).toBeLessThanOrEqual(100)
      expect(point.y).toBeGreaterThanOrEqual(0)
      expect(point.y).toBeLessThanOrEqual(100)
    }
  })
})
