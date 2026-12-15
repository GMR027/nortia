import { useId } from 'react'
import {
  laneDirections,
  laneState,
  type JunctionCandidate,
  type LaneDirection,
  type LaneState,
} from './junctionView'

const MAP_BG = '#e8e6df'
const BLOCK = '#d5d1c5'
const BLOCK_BORDER = '#c3bdae'
const PARK = '#d7e3cd'
const WATER = '#9fc4d4'
const ROAD = '#faf8f2'
const ROAD_EDGE = '#b8b1a1'
const ROUTE = '#1d4ed8'
const ROUTE_LIGHT = '#9cc4ff'
const CAR = '#e5484d'
const AMBER = '#f2c200'

type SceneProps = { candidate: JunctionCandidate }

function StreetLabel({
  x,
  y,
  text,
  rotate = 0,
  anchor = 'middle',
}: {
  x: number
  y: number
  text: string
  rotate?: number
  anchor?: 'start' | 'middle' | 'end'
}) {
  if (!text) return null
  return (
    <text
      x={x}
      y={y}
      transform={rotate ? `rotate(${rotate} ${x} ${y})` : undefined}
      textAnchor={anchor}
      fill="#67645c"
      fontSize="15"
      fontWeight="600"
      fontFamily="Inter, system-ui, sans-serif"
      letterSpacing="0.02em"
    >
      {text}
    </text>
  )
}

function MapBackground({ prefix }: { prefix: string }) {
  const blocks = [
    [28, 42, 150, 92],
    [198, 30, 92, 70],
    [318, 44, 132, 58],
    [560, 34, 116, 76],
    [694, 54, 82, 88],
    [26, 174, 116, 84],
    [176, 154, 166, 58],
    [370, 158, 92, 46],
    [520, 148, 96, 74],
    [650, 168, 124, 78],
    [40, 306, 84, 100],
    [154, 296, 126, 92],
    [588, 292, 92, 92],
    [696, 300, 80, 118],
    [26, 454, 110, 86],
    [164, 462, 94, 78],
    [284, 470, 78, 70],
    [474, 464, 88, 74],
    [602, 452, 106, 92],
    [722, 470, 54, 82],
    [44, 594, 136, 74],
    [202, 580, 96, 88],
    [332, 602, 78, 64],
    [470, 584, 78, 82],
    [574, 590, 108, 72],
    [700, 588, 74, 76],
  ] as const
  return (
    <>
      <rect width="800" height="700" fill={MAP_BG} />
      <rect x="18" y="346" width="168" height="96" rx="10" fill={PARK} opacity="0.9" />
      <path d="M660 18 Q720 14 782 36 L782 108 Q736 92 660 104 Z" fill={WATER} opacity="0.7" />
      {blocks.map(([x, y, width, height], index) => (
        <rect
          key={`${prefix}-block-${index}`}
          x={x}
          y={y}
          width={width}
          height={height}
          rx="5"
          fill={BLOCK}
          stroke={BLOCK_BORDER}
          strokeWidth="1.2"
        />
      ))}
      <g stroke="#cdc7b9" strokeWidth="2" opacity="0.75">
        <path d="M0 160 H800" />
        <path d="M0 286 H800" />
        <path d="M0 430 H800" />
        <path d="M0 566 H800" />
        <path d="M142 0 V700" />
        <path d="M558 0 V700" />
      </g>
    </>
  )
}

function Road({ d, width = 74 }: { d: string; width?: number | string }) {
  const roadWidth = Number(width)
  return (
    <>
      <path d={d} fill="none" stroke={ROAD_EDGE} strokeWidth={roadWidth + 5} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke={ROAD} strokeWidth={roadWidth} strokeLinecap="round" strokeLinejoin="round" />
    </>
  )
}

function RoutePath({ d, width = 13 }: { d: string; width?: number | string }) {
  const routeWidth = Number(width)
  return (
    <>
      <path d={d} fill="none" stroke="#ffffff" strokeWidth={routeWidth + 7} strokeLinecap="round" strokeLinejoin="round" opacity="0.95" />
      <path d={d} fill="none" stroke={ROUTE} strokeWidth={routeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <path
        d={d}
        fill="none"
        stroke={ROUTE_LIGHT}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="10 14"
        opacity="0.9"
        className="junction-dash-flow"
      />
    </>
  )
}

function EndArrow({ x, y, rotate = 0 }: { x: number; y: number; rotate?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <path
        d="M0 0 L-19 -13 L-19 13 Z"
        fill={ROUTE}
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </g>
  )
}

function CarArrow({ x, y, rotate = 0 }: { x: number; y: number; rotate?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <circle cx="0" cy="4" r="24" fill="#ffffff" opacity="0.55" />
      <path
        d="M0 -30 L18 20 L0 12 L-18 20 Z"
        fill={CAR}
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M0 -30 L0 12" stroke="#ffb3b6" strokeWidth="2" opacity="0.7" />
    </g>
  )
}

function LaneArrowTop({
  direction,
  color,
  x,
  y,
  scale = 1,
}: {
  direction: LaneDirection
  color: string
  x: number
  y: number
  scale?: number
}) {
  const transform = `translate(${x} ${y}) scale(${scale})`
  if (direction === 'left' || direction === 'slight-left' || direction === 'sharp-left') {
    return (
      <g transform={transform} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 34 L14 18 Q14 10 22 10 L36 10" />
        <path d="M30 4 L38 10 L30 16" />
      </g>
    )
  }
  if (direction === 'right' || direction === 'slight-right' || direction === 'sharp-right') {
    return (
      <g transform={transform} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M26 34 L26 18 Q26 10 18 10 L4 10" />
        <path d="M10 4 L2 10 L10 16" />
      </g>
    )
  }
  if (direction === 'uturn') {
    return (
      <g transform={transform} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 34 L14 18 Q14 6 24 6 Q34 6 34 18 L34 30" />
        <path d="M28 24 L34 32 L40 24" />
      </g>
    )
  }
  return (
    <g transform={transform} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 34 L20 8" />
      <path d="M12 16 L20 6 L28 16" />
    </g>
  )
}

function targetStreet(candidate: JunctionCandidate): string {
  return (
    candidate.maneuver?.streetName ??
    candidate.maneuver?.beginStreetName ??
    candidate.surface?.name ??
    'Destino'
  )
}

function TurnScene({ candidate }: SceneProps) {
  const prefix = `turn-${useId().replace(/:/g, '')}`
  const direction = candidate.direction
  const left = direction.includes('left')
  const right = direction.includes('right')
  const uturn = direction === 'uturn'
  const straight = !left && !right && !uturn

  const route = uturn
    ? 'M 460 470 L 460 300 Q 460 250 400 250 Q 340 250 340 300 L 340 430'
    : straight
      ? 'M 400 470 L 400 250'
      : left
        ? 'M 430 470 L 430 360 Q 430 330 400 330 L 210 330'
        : 'M 370 470 L 370 360 Q 370 330 400 330 L 590 330'

  const carX = uturn ? 460 : straight ? 400 : left ? 430 : 370
  const endX = uturn ? 340 : straight ? 400 : left ? 210 : 590
  const endY = uturn ? 430 : straight ? 250 : 330
  const arrowRotate = uturn ? 90 : straight ? -90 : left ? 180 : 0

  return (
    <svg
      viewBox="0 0 800 700"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={candidate.instruction || 'Maniobra'}
      className="h-full w-full"
    >
      <MapBackground prefix={prefix} />
      {/* Primero todos los bordes y luego el asfalto: la intersección queda fusionada. */}
      <g fill="none" stroke={ROAD_EDGE} strokeLinecap="round" strokeLinejoin="round">
        <path d="M 400 760 L 400 -40" strokeWidth="93" />
        <path d="M -40 340 L 840 340" strokeWidth="93" />
      </g>
      <g fill="none" stroke={ROAD} strokeLinecap="round" strokeLinejoin="round">
        <path d="M 400 760 L 400 -40" strokeWidth="88" />
        <path d="M -40 340 L 840 340" strokeWidth="88" />
      </g>
      <RoutePath d={route} />
      <EndArrow x={endX} y={endY} rotate={arrowRotate} />
      <CarArrow x={carX} y={462} rotate={0} />
      <StreetLabel
        x={straight || uturn ? 448 : left ? 625 : 175}
        y={uturn ? 280 : straight ? 240 : 322}
        text={targetStreet(candidate)}
        anchor={straight || uturn ? 'start' : left ? 'end' : 'start'}
      />
    </svg>
  )
}

function LaneScene({ candidate }: SceneProps) {
  const prefix = `lane-${useId().replace(/:/g, '')}`
  const lanes =
    candidate.lanes && candidate.lanes.length > 0
      ? candidate.lanes.map((lane) => ({
          directions: laneDirections(lane.directions),
          state: laneState(lane, candidate.maneuver?.type ?? 0),
        }))
      : [
          {
            directions: [candidate.direction] as LaneDirection[],
            state: 'recommended' as LaneState,
          },
        ]
  const count = Math.max(1, lanes.length)
  const left = 264
  const right = 536
  const top = 214
  const bottom = 590
  const laneWidth = (right - left) / count
  const recommendedIndex = Math.max(
    0,
    lanes.findIndex((lane) => lane.state === 'recommended'),
  )
  const recommendedX = left + laneWidth * recommendedIndex + laneWidth / 2

  return (
    <svg
      viewBox="0 0 800 700"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={candidate.instruction || 'Carriles'}
      className="h-full w-full"
    >
      <MapBackground prefix={prefix} />
      <Road d={`M ${left + 20} 720 L ${left + 20} ${top - 20}`} width="36" />
      <Road d={`M ${right - 20} 720 L ${right - 20} ${top - 20}`} width="36" />
      <rect
        x={left}
        y={top}
        width={right - left}
        height={bottom - top}
        rx="20"
        fill={ROAD}
        stroke={ROAD_EDGE}
        strokeWidth="4"
      />
      {lanes.map((lane, index) => {
        const laneLeft = left + laneWidth * index
        const center = laneLeft + laneWidth / 2
        const recommended = lane.state === 'recommended'
        const invalid = lane.state === 'invalid'
        return (
          <g key={`lane-${index}`}>
            {recommended ? (
              <rect
                x={laneLeft + 3}
                y={top + 4}
                width={laneWidth - 6}
                height={bottom - top - 8}
                rx="14"
                fill={ROUTE}
                opacity="0.1"
              />
            ) : null}
            {index > 0 ? (
              <line
                x1={laneLeft}
                y1={top + 12}
                x2={laneLeft}
                y2={bottom - 12}
                stroke={recommended || lanes[index - 1]?.state === 'recommended' ? '#9aa5b4' : '#d4cdc0'}
                strokeWidth="3"
                strokeDasharray="13 15"
              />
            ) : null}
            {invalid ? (
              <g stroke="#a7a196" strokeWidth="5" opacity="0.7" strokeLinecap="round">
                <line x1={center - 16} y1={370} x2={center + 16} y2={402} />
                <line x1={center + 16} y1={370} x2={center - 16} y2={402} />
              </g>
            ) : (
              <>
                <LaneArrowTop
                  direction={lane.directions[0] ?? 'straight'}
                  color={recommended ? ROUTE : '#8b8578'}
                  x={center - 20}
                  y={330}
                  scale={1.05}
                />
                {lane.directions[1] ? (
                  <LaneArrowTop
                    direction={lane.directions[1]}
                    color={recommended ? '#5477df' : '#aaa396'}
                    x={center + 18}
                    y={330}
                    scale={0.7}
                  />
                ) : null}
              </>
            )}
          </g>
        )
      })}
      <line x1={left} y1={top} x2={left} y2={bottom} stroke={ROAD_EDGE} strokeWidth="3" />
      <line x1={right} y1={top} x2={right} y2={bottom} stroke={ROAD_EDGE} strokeWidth="3" />
      <RoutePath d={`M ${recommendedX} 570 L ${recommendedX} ${top - 10}`} width="10" />
      <EndArrow x={recommendedX} y={top - 10} rotate={0} />
      <CarArrow x={recommendedX} y={552} rotate={0} />
      <StreetLabel x={400} y={640} text={targetStreet(candidate)} />
      <g fill="#67645c" fontSize="13" fontWeight="600" fontFamily="Inter, system-ui, sans-serif" textAnchor="middle">
        <text x="400" y="668">Carriles de la vía</text>
      </g>
    </svg>
  )
}

function RoundaboutScene({ candidate }: SceneProps) {
  const prefix = `round-${useId().replace(/:/g, '')}`
  const exit = candidate.roundaboutExit ?? 2
  const exits = Math.max(4, Math.min(6, exit + 2))
  const center = { x: 400, y: 350 }
  const rx = 166
  const ry = 112
  const routeRx = rx - 26
  const routeRy = ry - 20
  const exitAngle = -140 + ((exit - 1) * 360) / exits
  const radians = (exitAngle * Math.PI) / 180
  const arcEnd = {
    x: center.x + Math.cos(radians) * routeRx,
    y: center.y + Math.sin(radians) * routeRy,
  }
  const outX = center.x + Math.cos(radians) * (rx + 100)
  const outY = center.y + Math.sin(radians) * (ry + 72)
  const spokeEnd = {
    x: center.x + Math.cos(radians) * (rx + 20),
    y: center.y + Math.sin(radians) * (ry + 10),
  }
  // Giro a la derecha: la ruta recorre la glorieta en sentido antihorario.
  const route = `M 400 560 L 400 ${center.y + routeRy} A ${routeRx} ${routeRy} 0 0 0 ${arcEnd.x} ${arcEnd.y} L ${outX} ${outY}`
  const spokePaths = [
    'M 400 760 L 400 442',
    `M ${outX} ${outY} L ${spokeEnd.x} ${spokeEnd.y}`,
  ]

  return (
    <svg
      viewBox="0 0 800 700"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={candidate.instruction || 'Glorieta'}
      className="h-full w-full"
    >
      <MapBackground prefix={prefix} />
      {/* Bordes de todos los brazos y del anillo primero. */}
      <g fill="none" stroke={ROAD_EDGE} strokeLinecap="round" strokeLinejoin="round">
        {spokePaths.map((d, index) => (
          <path key={index} d={d} strokeWidth="89" />
        ))}
        <ellipse cx={center.x} cy={center.y} rx={rx + 8} ry={ry + 8} strokeWidth="90" />
      </g>
      {/* Asfalto de todos los brazos y del anillo: sin costuras internas. */}
      <g fill="none" stroke={ROAD} strokeLinecap="round" strokeLinejoin="round">
        {spokePaths.map((d, index) => (
          <path key={index} d={d} strokeWidth="84" />
        ))}
        <ellipse cx={center.x} cy={center.y} rx={rx} ry={ry} strokeWidth="82" />
      </g>
      <ellipse cx={center.x} cy={center.y} rx={rx - 60} ry={ry - 46} fill={PARK} stroke="#bcccb2" strokeWidth="3" />
      <ellipse cx={center.x} cy={center.y} rx={rx - 78} ry={ry - 60} fill="#c6d9bb" opacity="0.8" />
      <g>
        <circle cx={center.x - 34} cy={center.y - 14} r="13" fill="#6d9d6d" />
        <rect x={center.x - 36} y={center.y - 2} width="4" height="15" fill="#695442" />
        <circle cx={center.x + 38} cy={center.y + 8} r="10" fill="#7ca97b" />
        <rect x={center.x + 36} y={center.y + 18} width="4" height="12" fill="#695442" />
        <circle cx={center.x} cy={center.y - 30} r="8" fill={AMBER} />
      </g>
      <path d={route} fill="none" stroke="#ffffff" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" />
      <path d={route} fill="none" stroke={ROUTE} strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
      <path d={route} fill="none" stroke={ROUTE_LIGHT} strokeWidth="2.5" strokeDasharray="10 14" className="junction-dash-flow" />
      <EndArrow x={outX} y={outY} rotate={exitAngle + 90} />
      <CarArrow x={400} y={528} rotate={0} />
      <g transform={`translate(${center.x} ${center.y})`}>
        <circle r="21" fill={AMBER} stroke="#ffffff" strokeWidth="3" />
        <text y="7" textAnchor="middle" fill="#3a2d00" fontSize="18" fontWeight="800" fontFamily="Inter, system-ui, sans-serif">
          {exit}
        </text>
      </g>
      <StreetLabel x={400} y={636} text={targetStreet(candidate)} />
    </svg>
  )
}

function PassageScene({ candidate }: SceneProps) {
  const prefix = `passage-${useId().replace(/:/g, '')}`
  const isTunnel = candidate.kind === 'tunnel'
  return (
    <svg
      viewBox="0 0 800 700"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={candidate.instruction || (isTunnel ? 'Túnel' : 'Puente')}
      className="h-full w-full"
    >
      <MapBackground prefix={prefix} />
      {!isTunnel ? (
        <rect x="0" y="330" width="800" height="150" fill={WATER} opacity="0.85" />
      ) : null}
      <Road d="M 400 760 L 400 180" width="92" />
      {isTunnel ? (
        <>
          <rect x="330" y="286" width="140" height="160" rx="36" fill="#5c5a52" />
          <rect x="344" y="300" width="112" height="132" rx="26" fill="#3c3b36" />
          <path d="M370 432 L370 360 Q370 326 400 326 Q430 326 430 360 L430 432 Z" fill="#1f2020" />
          <g fill="#f2c200">
            <circle cx="374" cy="350" r="4" />
            <circle cx="426" cy="350" r="4" />
          </g>
        </>
      ) : (
        <>
          <rect x="0" y="342" width="800" height="14" fill="#d8d3c7" />
          <g stroke="#9d9789" strokeWidth="4">
            <path d="M120 330 L120 450" />
            <path d="M680 330 L680 450" />
          </g>
          <g stroke="#ffffff" strokeWidth="3" opacity="0.8">
            <path d="M120 342 L680 342" />
            <path d="M120 372 L680 372" />
          </g>
        </>
      )}
      <RoutePath d="M 400 575 L 400 235" width="12" />
      <CarArrow x={400} y={558} rotate={0} />
      <StreetLabel x={400} y={630} text={targetStreet(candidate)} />
    </svg>
  )
}

export function JunctionScene({ candidate }: SceneProps) {
  switch (candidate.kind) {
    case 'lanes':
      return <LaneScene candidate={candidate} />
    case 'roundabout':
      return <RoundaboutScene candidate={candidate} />
    case 'tunnel':
    case 'bridge':
      return <PassageScene candidate={candidate} />
    default:
      return <TurnScene candidate={candidate} />
  }
}
