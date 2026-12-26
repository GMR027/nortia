import type { LaneDirection } from './junctionView'

/** Trazos hacia la izquierda en un cuadro de 40 × 40; la derecha es su espejo. */
const PATHS = {
  straight: ['M20 36 L20 7', 'M12 15 L20 6 L28 15'],
  turn: ['M20 36 L20 20 Q20 12 12 12 L6 12', 'M12 5 L5 12 L12 19'],
  slight: ['M20 36 L20 24 L9 10', 'M8 19 L8 9 L18 9'],
  sharp: ['M20 36 L20 11 L9 23', 'M8 13 L8 24 L19 24'],
  uturn: ['M25 36 L25 14 Q25 6 18 6 Q11 6 11 14 L11 26', 'M4 20 L11 27 L18 20'],
} as const

const SHAPES: Record<
  LaneDirection,
  { path: keyof typeof PATHS; mirrored?: boolean }
> = {
  straight: { path: 'straight' },
  left: { path: 'turn' },
  'slight-left': { path: 'slight' },
  'sharp-left': { path: 'sharp' },
  'merge-left': { path: 'slight' },
  right: { path: 'turn', mirrored: true },
  'slight-right': { path: 'slight', mirrored: true },
  'sharp-right': { path: 'sharp', mirrored: true },
  'merge-right': { path: 'slight', mirrored: true },
  uturn: { path: 'uturn' },
}

export function LaneArrow({
  direction,
  color,
  x = 0,
  y = 0,
  scale = 1,
  opacity = 1,
}: {
  direction: LaneDirection
  color: string
  x?: number
  y?: number
  scale?: number
  opacity?: number
}) {
  const { path, mirrored } = SHAPES[direction]
  return (
    <g
      transform={`translate(${x} ${y}) scale(${scale})${
        mirrored ? ' translate(40 0) scale(-1 1)' : ''
      }`}
      fill="none"
      stroke={color}
      strokeOpacity={opacity}
      strokeWidth="5"
      strokeLinecap="round"
      strokeLinejoin="round"
      data-lane-direction={direction}
    >
      {PATHS[path].map((d) => (
        <path key={d} d={d} />
      ))}
    </g>
  )
}
