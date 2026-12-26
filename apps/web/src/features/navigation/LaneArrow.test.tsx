import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LaneArrow } from './LaneArrow'
import type { LaneDirection } from './junctionView'

function markup(direction: LaneDirection): string {
  return renderToStaticMarkup(
    <svg>
      <LaneArrow direction={direction} color="#000" />
    </svg>,
  )
}

describe('LaneArrow', () => {
  it('la izquierda apunta a la izquierda y la derecha es su espejo', () => {
    // El trazo sale del centro (x=20) y termina en x=6, a la izquierda.
    expect(markup('left')).toContain('L6 12')
    expect(markup('left')).not.toContain('scale(-1 1)')
    expect(markup('right')).toContain('L6 12')
    expect(markup('right')).toContain('scale(-1 1)')
  })

  it('distingue giros leves y cerrados', () => {
    const shapes = (['left', 'slight-left', 'sharp-left', 'straight', 'uturn'] as const).map(
      (direction) => markup(direction).replace(/data-lane-direction="[^"]*"/, ''),
    )
    expect(new Set(shapes).size).toBe(5)
  })
})
