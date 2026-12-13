import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/utils'

type BadgeTone = 'neutral' | 'success' | 'warning' | 'accent' | 'danger'

const tones: Record<BadgeTone, string> = {
  neutral: 'border-map-border bg-map-primary text-map-muted',
  success: 'border-success/40 bg-success/10 text-success',
  warning: 'border-warning/50 bg-warning/10 text-warning',
  accent: 'border-mercedes-accent/50 bg-mercedes-accent/10 text-mercedes-accent',
  danger: 'border-danger/50 bg-danger/10 text-danger',
}

export function Badge({
  tone = 'neutral',
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        'inline-flex min-h-7 items-center rounded-full border px-2.5 text-xs font-semibold',
        tones[tone],
        className,
      )}
      {...props}
    />
  )
}
