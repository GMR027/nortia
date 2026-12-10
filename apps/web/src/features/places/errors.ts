export class PlaceError extends Error {
  code: string

  constructor(code: string) {
    super(code)
    this.name = 'PlaceError'
    this.code = code
  }
}

export function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true

  if (error instanceof TypeError) return true

  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error && 'message' in error
        ? String((error as { message: unknown }).message)
        : ''

  const lower = message.toLowerCase()
  return (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('fetch failed') ||
    lower.includes('load failed')
  )
}

export function placeErrorKey(error: unknown, fallback = 'saveError'): string {
  if (error instanceof PlaceError) return error.code
  if (isNetworkError(error)) return 'networkError'
  return fallback
}
