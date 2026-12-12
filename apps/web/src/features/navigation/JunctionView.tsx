import { Map, Maximize2, Minimize2 } from 'lucide-react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { formatDistance } from '../routing/format'
import {
  junctionDirectionForManeuver,
  laneDirections,
  laneState,
  type JunctionCandidate,
  type LaneDirection,
  type LaneState,
} from './junctionView'

type JunctionViewProps = {
  candidate: JunctionCandidate
  fullscreen: boolean
  layout: 'top_bottom' | 'side_by_side'
  canExitFullscreen?: boolean
  onFullscreen: () => void
  onPeekMap: () => void
  onExitFullscreen?: () => void
  /** En Ajustes se muestra como maqueta: sin botones ni relleno de navegación. */
  preview?: boolean
}

type LaneVisual = {
  directions: LaneDirection[]
  state: LaneState
}

const LANE_FILL: Record<LaneState, string> = {
  recommended: '#f2c200',
  possible: '#d0d0d0',
  invalid: '#5a5a5a',
}

const LANE_INK: Record<LaneState, string> = {
  recommended: '#1b1600',
  possible: '#16222e',
  invalid: '#d7dde2',
}

function kindLabel(
  candidate: JunctionCandidate,
  t: TFunction<'navigation'>,
): string {
  switch (candidate.kind) {
    case 'roundabout':
      return t('junctionRoundabout')
    case 'lanes':
      return t('junctionLanes')
    case 'tunnel':
      return t('junctionTunnel')
    case 'bridge':
      return t('junctionBridge')
    default:
      return t('junctionManeuver')
  }
}

function laneVisuals(candidate: JunctionCandidate): LaneVisual[] {
  if (candidate.lanes && candidate.lanes.length > 0 && candidate.maneuver) {
    return candidate.lanes.map((lane) => ({
      directions: laneDirections(lane.directions),
      state: laneState(lane, candidate.maneuver?.type ?? 0),
    }))
  }

  const direction =
    candidate.maneuver?.type !== undefined
      ? junctionDirectionForManeuver(candidate.maneuver.type)
      : candidate.direction

  return [
    {
      directions: [direction],
      state: 'recommended',
    },
  ]
}

function LaneArrow({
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
    const bend = direction === 'sharp-left' ? 22 : direction === 'slight-left' ? 8 : 15
    return (
      <g transform={transform} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d={`M2 34 L2 ${12 + bend} Q2 ${8 + bend / 2} ${10 + bend} ${8 + bend / 2} L24 ${8 + bend / 2}`} />
        <path d={`M18 ${2 + bend / 2} L26 ${8 + bend / 2} L18 ${14 + bend / 2}`} />
      </g>
    )
  }

  if (direction === 'right' || direction === 'slight-right' || direction === 'sharp-right') {
    const bend = direction === 'sharp-right' ? 22 : direction === 'slight-right' ? 8 : 15
    return (
      <g transform={transform} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d={`M24 34 L24 ${12 + bend} Q24 ${8 + bend / 2} ${16 - bend} ${8 + bend / 2} L2 ${8 + bend / 2}`} />
        <path d={`M8 ${2 + bend / 2} L0 ${8 + bend / 2} L8 ${14 + bend / 2}`} />
      </g>
    )
  }

  if (direction === 'uturn') {
    return (
      <g transform={transform} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 34 L4 14 Q4 2 16 2 Q28 2 28 14 L28 30" />
        <path d="M22 24 L28 32 L34 24" />
      </g>
    )
  }

  if (direction === 'merge-left' || direction === 'merge-right') {
    const flip = direction === 'merge-left' ? -1 : 1
    return (
      <g transform={`${transform} scale(${flip} 1)`} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 34 L14 20 Q14 8 26 8 L34 8" />
        <path d="M28 2 L36 8 L28 14" />
      </g>
    )
  }

  return (
    <g transform={transform} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 34 L14 8" />
      <path d="M7 15 L14 6 L21 15" />
    </g>
  )
}

function LaneDiagram({ candidate }: { candidate: JunctionCandidate }) {
  const { t } = useTranslation('navigation')
  const lanes = laneVisuals(candidate)
  const width = Math.max(120, lanes.length * 92)
  const startX = 400 - width / 2
  const hasRealLanes = Boolean(candidate.lanes?.length)

  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center gap-4">
      <svg
        viewBox="0 0 800 330"
        role="img"
        aria-label={t('junctionLanesAria')}
        className="h-full max-h-[19rem] w-full"
      >
        <defs>
          <linearGradient id="junction-road" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#223242" />
            <stop offset="100%" stopColor="#101d29" />
          </linearGradient>
        </defs>

        <path d={`M ${startX - 24} 300 L ${startX + width + 24} 300 L ${startX + width + 70} 330 L ${startX - 70} 330 Z`} fill="url(#junction-road)" />
        {lanes.map((lane, index) => {
          const x = startX + index * 92
          const visibleDirections = lane.directions.slice(0, 2)
          return (
            <g key={`${index}-${lane.state}`}>
              <rect
                x={x}
                y={58}
                width={82}
                height={222}
                rx={12}
                fill={LANE_FILL[lane.state]}
                opacity={lane.state === 'invalid' ? 0.92 : 1}
              />
              <rect
                x={x}
                y={58}
                width={82}
                height={222}
                rx={12}
                fill="none"
                stroke={lane.state === 'recommended' ? '#ffe27a' : '#7d8b99'}
                strokeWidth={lane.state === 'recommended' ? 3 : 1.5}
              />
              {lane.state === 'invalid' ? (
                <g stroke={LANE_INK.invalid} strokeWidth="8" strokeLinecap="round">
                  <path d={`M ${x + 25} 145 L ${x + 57} 193`} />
                  <path d={`M ${x + 57} 145 L ${x + 25} 193`} />
                </g>
              ) : visibleDirections.length > 1 ? (
                <>
                  <LaneArrow direction={visibleDirections[0]} color={LANE_INK[lane.state]} x={x + 14} y={124} scale={0.8} />
                  <LaneArrow direction={visibleDirections[1]} color={LANE_INK[lane.state]} x={x + 41} y={124} scale={0.8} />
                </>
              ) : (
                <LaneArrow
                  direction={visibleDirections[0] ?? 'straight'}
                  color={LANE_INK[lane.state]}
                  x={x + 24}
                  y={102}
                  scale={1.1}
                />
              )}
            </g>
          )
        })}
        <text x="400" y="44" textAnchor="middle" fill="#d7dde2" fontSize="22" fontWeight="600">
          {kindLabel(candidate, t)}
        </text>
      </svg>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-map-muted">
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="size-3 rounded-sm bg-mercedes-accent" />
          {t('junctionLaneRecommended')}
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="size-3 rounded-sm bg-[#d0d0d0]" />
          {t('junctionLanePossible')}
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="grid size-3 place-items-center rounded-sm bg-[#5a5a5a] text-[10px] leading-none text-white">×</span>
          {t('junctionLaneInvalid')}
        </span>
        {!hasRealLanes ? (
          <span className="basis-full text-center text-xs text-map-muted">
            {t('junctionLanesFallback')}
          </span>
        ) : null}
      </div>
    </div>
  )
}

function RoundaboutDiagram({ candidate }: { candidate: JunctionCandidate }) {
  const { t } = useTranslation('navigation')
  const exit = candidate.roundaboutExit ?? 2
  const exits = Math.max(3, Math.min(6, exit + 2))
  const radius = 112
  const center = 400
  const spokes = Array.from({ length: exits }, (_, index) => {
    const angle = (-90 + (360 / exits) * index) * (Math.PI / 180)
    return {
      index: index + 1,
      x: center + Math.cos(angle) * radius,
      y: 170 + Math.sin(angle) * radius,
      angle,
    }
  })
  const chosen = spokes[(exit - 1) % spokes.length] ?? spokes[0]

  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center gap-3">
      <svg
        viewBox="0 0 800 340"
        role="img"
        aria-label={t('junctionRoundaboutAria', { number: exit })}
        className="h-full max-h-[22rem] w-full"
      >
        <defs>
          <radialGradient id="junction-roundabout-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#1d3346" />
            <stop offset="100%" stopColor="#0b1a2b" />
          </radialGradient>
        </defs>
        <circle cx={center} cy={170} r={radius + 54} fill="url(#junction-roundabout-glow)" />
        <circle cx={center} cy={170} r={radius} fill="#16222e" stroke="#56697a" strokeWidth="40" />
        <circle cx={center} cy={170} r={radius - 34} fill="#0b1a2b" stroke="#2d4152" strokeWidth="2" />
        {spokes.map((spoke) => (
          <g key={spoke.index}>
            <path
              d={`M ${center + Math.cos(spoke.angle) * (radius - 26)} ${170 + Math.sin(spoke.angle) * (radius - 26)} L ${spoke.x} ${spoke.y}`}
              stroke={spoke.index === exit ? '#f2c200' : '#7d8b99'}
              strokeWidth={spoke.index === exit ? 18 : 12}
              strokeLinecap="round"
            />
            <circle
              cx={spoke.x}
              cy={spoke.y}
              r={spoke.index === exit ? 19 : 12}
              fill={spoke.index === exit ? '#f2c200' : '#d0d0d0'}
              stroke="#0b1a2b"
              strokeWidth="3"
            />
          </g>
        ))}
        <g transform={`translate(${chosen.x} ${chosen.y})`}>
          <circle r="31" fill="#f2c200" opacity="0.2" />
          <circle r="19" fill="#f2c200" />
          <text y="7" textAnchor="middle" fill="#1b1600" fontSize="20" fontWeight="800">
            {exit}
          </text>
        </g>
        <path d={`M ${center - 28} 338 L ${center - 28} 292 Q ${center} 260 ${center + 28} 292 L ${center + 28} 338`} fill="#223242" stroke="#56697a" strokeWidth="2" />
        <path d={`M ${center} 326 L ${center} 292`} stroke="#f2c200" strokeWidth="7" strokeLinecap="round" />
        <path d={`M ${center} 292 L ${center - 12} 310 M ${center} 292 L ${center + 12} 310`} stroke="#f2c200" strokeWidth="7" strokeLinecap="round" />
        <text x="400" y="30" textAnchor="middle" fill="#d7dde2" fontSize="22" fontWeight="600">
          {t('junctionExit', { number: exit })}
        </text>
      </svg>
      <p className="text-sm text-map-muted">{t('junctionRoundaboutHint')}</p>
    </div>
  )
}

function PassageDiagram({ candidate }: { candidate: JunctionCandidate }) {
  const { t } = useTranslation('navigation')
  const isTunnel = candidate.kind === 'tunnel'

  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center gap-3">
      <svg
        viewBox="0 0 800 330"
        role="img"
        aria-label={isTunnel ? t('junctionTunnel') : t('junctionBridge')}
        className="h-full max-h-[22rem] w-full"
      >
        <rect x="0" y="0" width="800" height="330" fill="#0b1a2b" />
        {isTunnel ? (
          <>
            <path d="M 160 300 L 160 170 Q 160 52 400 52 Q 640 52 640 170 L 640 300 Z" fill="#16222e" stroke="#56697a" strokeWidth="16" />
            <path d="M 205 300 L 205 175 Q 205 95 400 95 Q 595 95 595 175 L 595 300 Z" fill="#07111c" />
            <path d="M 232 300 L 232 180 Q 232 124 400 124 Q 568 124 568 180 L 568 300 Z" fill="#223242" />
            <path d="M 400 300 L 400 124" stroke="#f2c200" strokeWidth="6" strokeDasharray="18 16" opacity="0.8" />
            <path d="M 255 112 L 545 112" stroke="#9cc4ff" strokeWidth="4" opacity="0.5" />
            <path d="M 255 112 L 255 88 M 545 112 L 545 88" stroke="#9cc4ff" strokeWidth="4" opacity="0.5" />
          </>
        ) : (
          <>
            <rect x="0" y="240" width="800" height="90" fill="#12364b" />
            <path d="M 0 255 Q 130 225 260 255 T 520 255 T 800 255" fill="none" stroke="#2d6b89" strokeWidth="4" opacity="0.7" />
            <path d="M 105 240 L 105 105 L 695 105 L 695 240" fill="none" stroke="#d0d0d0" strokeWidth="12" />
            <path d="M 105 128 L 695 128" stroke="#f2c200" strokeWidth="7" />
            <path d="M 125 105 L 125 240 M 675 105 L 675 240" stroke="#56697a" strokeWidth="7" />
            <path d="M 105 160 L 695 160 M 105 200 L 695 200" stroke="#7d8b99" strokeWidth="3" opacity="0.7" />
            <path d="M 400 240 L 400 106" stroke="#f2c200" strokeWidth="5" strokeDasharray="14 12" />
          </>
        )}
        <text x="400" y="315" textAnchor="middle" fill="#d7dde2" fontSize="20" fontWeight="600">
          {isTunnel ? t('junctionTunnel') : t('junctionBridge')}
        </text>
      </svg>
      <p className="text-center text-sm text-map-muted">
        {candidate.surface?.name || candidate.instruction || (isTunnel ? t('junctionTunnelHint') : t('junctionBridgeHint'))}
      </p>
    </div>
  )
}

function TurnDiagram({ candidate }: { candidate: JunctionCandidate }) {
  const { t } = useTranslation('navigation')
  const direction = candidate.direction
  const left =
    direction === 'left' ||
    direction === 'slight-left' ||
    direction === 'sharp-left'
  const right =
    direction === 'right' ||
    direction === 'slight-right' ||
    direction === 'sharp-right'
  const uturn = direction === 'uturn'
  const path = left
    ? 'M 400 300 L 400 170 Q 400 120 340 120 L 250 120'
    : right
      ? 'M 400 300 L 400 170 Q 400 120 460 120 L 550 120'
      : uturn
        ? 'M 400 300 L 400 210 Q 400 130 470 130 Q 540 130 540 210 L 540 250'
        : 'M 400 300 L 400 100'
  const arrow = left
    ? 'M 250 120 L 270 104 L 270 136 Z'
    : right
      ? 'M 550 120 L 530 104 L 530 136 Z'
      : uturn
        ? 'M 540 250 L 524 270 L 556 270 Z'
        : 'M 400 100 L 384 120 L 416 120 Z'

  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center gap-3">
      <svg
        viewBox="0 0 800 330"
        role="img"
        aria-label={candidate.instruction || t('junctionManeuver')}
        className="h-full max-h-[22rem] w-full"
      >
        <rect x="0" y="0" width="800" height="330" fill="#0b1a2b" />
        <path d="M 320 330 L 320 0 L 480 0 L 480 330 Z" fill="#16222e" stroke="#3a4a5a" strokeWidth="3" />
        <path d="M 400 320 L 400 20" stroke="#7d8b99" strokeWidth="4" strokeDasharray="18 16" />
        <path d={path} fill="none" stroke="#f2c200" strokeWidth="18" strokeLinecap="round" strokeLinejoin="round" />
        <path d={arrow} fill="#f2c200" />
      </svg>
      <p className="text-center text-sm text-map-muted">{t('junctionTurnHint')}</p>
    </div>
  )
}

function Diagram({ candidate }: { candidate: JunctionCandidate }) {
  switch (candidate.kind) {
    case 'roundabout':
      return <RoundaboutDiagram candidate={candidate} />
    case 'lanes':
      return <LaneDiagram candidate={candidate} />
    case 'tunnel':
    case 'bridge':
      return <PassageDiagram candidate={candidate} />
    default:
      return <TurnDiagram candidate={candidate} />
  }
}

export function JunctionView({
  candidate,
  fullscreen,
  layout,
  canExitFullscreen = false,
  onFullscreen,
  onPeekMap,
  onExitFullscreen,
  preview = false,
}: JunctionViewProps) {
  const { t } = useTranslation('navigation')
  const distance = formatDistance(candidate.distance)
  const unit = distance.unit === 'm' ? t('unitM') : t('unitKm')
  const distanceText =
    candidate.distanceMode === 'inside'
      ? t('junctionRemaining', { distance: `${distance.value} ${unit}` })
      : t('inDistance', { distance: `${distance.value} ${unit}` })
  const label = kindLabel(candidate, t)
  const exitLabel =
    candidate.kind === 'roundabout' && candidate.roundaboutExit
      ? t('junctionExit', { number: candidate.roundaboutExit })
      : null

  return (
    <section
      data-testid="junction-view"
      data-kind={candidate.kind}
      data-fullscreen={fullscreen ? 'true' : 'false'}
      data-layout={layout}
      data-preview={preview ? 'true' : 'false'}
      aria-label={`${label}. ${distanceText}. ${candidate.instruction}`}
      className={`flex h-full min-h-0 w-full flex-col bg-map-primary-strong text-map-text ${
        fullscreen && !preview ? 'pt-[12rem] sm:pt-[9.5rem]' : ''
      }`}
    >
      <header className="flex items-start justify-between gap-3 border-b border-map-border/70 px-4 py-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-mercedes-accent">
            {t('junctionTitle')}
          </p>
          <h2 className="mt-0.5 truncate text-lg font-semibold leading-tight">
            {label}
            {exitLabel ? ` · ${exitLabel}` : ''}
          </h2>
        </div>

        {!preview ? (
          <div className="flex shrink-0 items-center gap-2">
            {fullscreen ? (
              <>
                {canExitFullscreen && onExitFullscreen ? (
                  <button
                    type="button"
                    onClick={onExitFullscreen}
                    aria-label={t('junctionExitFullscreen')}
                    title={t('junctionExitFullscreen')}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <Minimize2 aria-hidden="true" size={19} />
                    <span className="hidden sm:inline">
                      {t('junctionExitFullscreen')}
                    </span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={onPeekMap}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-mercedes-accent px-3 text-sm font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <Map aria-hidden="true" size={19} />
                  {t('junctionMap')}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onFullscreen}
                aria-label={t('junctionFullscreen')}
                title={t('junctionFullscreen')}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <Maximize2 aria-hidden="true" size={19} />
                <span className="whitespace-nowrap">{t('junctionFullscreen')}</span>
              </button>
            )}
          </div>
        ) : null}
      </header>

      <div className="flex min-h-0 flex-1 flex-col px-4 pb-3 pt-2">
        <div className="flex items-baseline gap-3">
          <p className="shrink-0 whitespace-nowrap text-2xl font-semibold leading-tight text-mercedes-accent">
            {distanceText}
          </p>
          {candidate.instruction && candidate.kind !== 'tunnel' && candidate.kind !== 'bridge' ? (
            <p className="min-w-0 truncate text-sm text-map-muted">{candidate.instruction}</p>
          ) : null}
        </div>

        <div className="min-h-0 flex-1 py-2">
          <Diagram candidate={candidate} />
        </div>
      </div>
    </section>
  )
}
