import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  CircleDot,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  GitMerge,
  Navigation,
  RotateCcw,
  Ship,
} from 'lucide-react'
import type { ManeuverIconName } from './navigation'

const icons = {
  left: CornerUpLeft,
  right: CornerUpRight,
  'slight-left': ArrowUpLeft,
  'slight-right': ArrowUpRight,
  'sharp-left': ArrowLeft,
  'sharp-right': ArrowRight,
  straight: ArrowUp,
  uturn: RotateCcw,
  roundabout: CircleDot,
  destination: Flag,
  merge: GitMerge,
  ferry: Ship,
  default: Navigation,
} as const

type ManeuverIconProps = {
  name: ManeuverIconName
  size?: number
  className?: string
}

export function ManeuverIcon({
  name,
  size = 40,
  className,
}: ManeuverIconProps) {
  const Icon = icons[name]
  return <Icon aria-hidden="true" size={size} className={className} />
}
