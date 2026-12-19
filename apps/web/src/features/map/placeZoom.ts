/**
 * Elige un zoom cómodo según el tipo de lugar de Nominatim.
 * Ciudades y estados se ven de lejos; calles y locales de cerca.
 */
export function zoomForPlaceType(type?: string): number {
  switch (type) {
    case 'country':
      return 5
    case 'state':
    case 'region':
    case 'province':
      return 8
    case 'county':
      return 10
    case 'city':
    case 'administrative':
      return 12
    case 'municipality':
    case 'town':
      return 13
    case 'village':
    case 'hamlet':
    case 'suburb':
    case 'neighbourhood':
    case 'quarter':
      return 14
    default:
      return 15
  }
}
