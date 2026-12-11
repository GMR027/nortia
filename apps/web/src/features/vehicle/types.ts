export type TruckProfile = {
  heightM?: number
  weightT?: number
  widthM?: number
  lengthM?: number
}

export type EbikeProfile = {
  rangeKm?: number
}

export type VehicleProfile = {
  truck?: TruckProfile
  ebike?: EbikeProfile
}

export type EbikeRangeWarning = 'missing' | 'exceeded' | null

export const EMPTY_VEHICLE_PROFILE: VehicleProfile = {}

/** ¿La cuenta ya guardó al menos una medida del camión? */
export function hasTruckProfile(profile: VehicleProfile): boolean {
  return Boolean(
    profile.truck && Object.keys(profile.truck).length > 0,
  )
}

/** Opciones de costing que entiende Valhalla para un camión. */
export function truckCostingOptions(
  profile: VehicleProfile,
): Record<string, number> | undefined {
  const truck = profile.truck
  if (!truck) return undefined

  const options: Record<string, number> = {}

  if (truck.heightM !== undefined) options.height = truck.heightM
  if (truck.weightT !== undefined) options.weight = truck.weightT
  if (truck.widthM !== undefined) options.width = truck.widthM
  if (truck.lengthM !== undefined) options.length = truck.lengthM

  return Object.keys(options).length > 0 ? options : undefined
}

/** Compara la distancia de la ruta (km) con la autonomía configurada. */
export function ebikeRangeWarning(
  profile: VehicleProfile,
  distanceKm: number,
): EbikeRangeWarning {
  const range = profile.ebike?.rangeKm

  if (!range || range <= 0) return 'missing'
  return distanceKm > range ? 'exceeded' : null
}
