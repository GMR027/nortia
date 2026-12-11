/**
 * Decodifica la polilínea que devuelve Valhalla.
 * Valhalla usa precisión 6 y el orden lat/lng; MapLibre espera [lng, lat].
 */
export function decodeValhallaShape(
  encoded: string,
  precision = 6,
): Array<[number, number]> {
  if (!encoded) return []

  const factor = 10 ** precision
  const coordinates: Array<[number, number]> = []
  let index = 0
  let lat = 0
  let lng = 0

  while (index < encoded.length) {
    let byte: number
    let shift = 0
    let result = 0

    do {
      byte = encoded.charCodeAt(index) - 63
      index += 1
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20)

    lat += result & 1 ? ~(result >> 1) : result >> 1

    shift = 0
    result = 0

    do {
      byte = encoded.charCodeAt(index) - 63
      index += 1
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20)

    lng += result & 1 ? ~(result >> 1) : result >> 1
    coordinates.push([lng / factor, lat / factor])
  }

  return coordinates
}
