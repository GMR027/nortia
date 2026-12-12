export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB'

  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(decimals)} GB`
  }

  return `${(bytes / (1024 * 1024)).toFixed(decimals)} MB`
}

export function formatPercent(value: number): string {
  return `${Math.max(0, Math.min(100, Math.round(value)))} %`
}
