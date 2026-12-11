export type DistanceFormat = {
  value: string
  unit: 'm' | 'km'
}

export type DurationFormat = {
  hours: number
  minutes: number
}

export function formatDistance(meters: number): DistanceFormat {
  if (!Number.isFinite(meters) || meters <= 0) {
    return { value: '0', unit: 'm' }
  }

  if (meters < 1000) {
    return { value: String(Math.round(meters)), unit: 'm' }
  }

  return {
    value: (meters / 1000).toFixed(1).replace('.0', ''),
    unit: 'km',
  }
}

export function formatDuration(seconds: number): DurationFormat {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return { hours: 0, minutes: 0 }
  }

  const totalMinutes = Math.max(1, Math.round(seconds / 60))

  return {
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
  }
}
