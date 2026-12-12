import { describe, expect, it } from 'vitest'
import { buildJunctionPreviewCandidate } from './junctionPreview'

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
})
