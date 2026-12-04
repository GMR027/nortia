import type { POI } from './types'

export function poiName(poi: POI): string | null {
  const { tags } = poi
  return tags.name || tags.brand || tags.operator || tags['ref'] || null
}

export function poiAddress(poi: POI): string | null {
  const { tags } = poi
  const street = tags['addr:street']
  const number = tags['addr:housenumber']
  const city = tags['addr:city'] || tags['addr:town'] || tags['addr:village']

  if (street) {
    return [number ? `${street} ${number}` : street, city].filter(Boolean).join(', ')
  }

  return tags['addr:full'] || tags.address || tags['contact:address'] || null
}
