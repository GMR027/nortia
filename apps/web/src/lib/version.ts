export const APP_VERSION =
  typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.1.0'

function versionParts(value: string): number[] {
  return value
    .trim()
    .replace(/^v/i, '')
    .split(/[+-]/, 1)[0]
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0)
}

function hasPrerelease(value: string): boolean {
  return value.includes('-')
}

/**
 * Compara versiones simples tipo 0.1.0. Devuelve -1, 0 o 1.
 * En simple: 0.10.0 es mayor que 0.9.9 y una beta es menor que su versión final.
 */
export function compareVersions(left: string, right: string): number {
  const a = versionParts(left)
  const b = versionParts(right)
  const length = Math.max(a.length, b.length)

  for (let index = 0; index < length; index += 1) {
    const aPart = a[index] ?? 0
    const bPart = b[index] ?? 0
    if (aPart !== bPart) return aPart > bPart ? 1 : -1
  }

  if (hasPrerelease(left) && !hasPrerelease(right)) return -1
  if (!hasPrerelease(left) && hasPrerelease(right)) return 1
  return 0
}

export function isVersionBelow(version: string, minimum: string): boolean {
  return compareVersions(version, minimum) < 0
}
