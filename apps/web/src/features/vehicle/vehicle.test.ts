import { describe, expect, it } from 'vitest'
import { parseVehicleProfile, vehicleProfileSchema } from './schema'
import {
  ebikeRangeWarning,
  hasTruckProfile,
  truckCostingOptions,
  type VehicleProfile,
} from './types'

const truckProfile: VehicleProfile = {
  truck: {
    heightM: 4.2,
    weightT: 18,
    widthM: 2.5,
    lengthM: 10,
  },
}

describe('perfil de vehículo', () => {
  it('traduce las medidas del camión a las opciones de Valhalla', () => {
    expect(truckCostingOptions(truckProfile)).toEqual({
      height: 4.2,
      weight: 18,
      width: 2.5,
      length: 10,
    })
    expect(truckCostingOptions({})).toBeUndefined()
    expect(hasTruckProfile(truckProfile)).toBe(true)
    expect(hasTruckProfile({ truck: {} })).toBe(false)
  })

  it('avisa cuando falta la autonomía o la ruta la supera', () => {
    expect(ebikeRangeWarning({}, 12)).toBe('missing')
    expect(ebikeRangeWarning({ ebike: { rangeKm: 0 } }, 12)).toBe('missing')
    expect(ebikeRangeWarning({ ebike: { rangeKm: 60 } }, 59.9)).toBeNull()
    expect(ebikeRangeWarning({ ebike: { rangeKm: 60 } }, 60.1)).toBe(
      'exceeded',
    )
  })

  it('valida y descarta perfiles con valores imposibles', () => {
    expect(
      parseVehicleProfile({
        truck: { heightM: 3.8, weightT: 12 },
        ebike: { rangeKm: 60 },
      }),
    ).toEqual({
      truck: { heightM: 3.8, weightT: 12 },
      ebike: { rangeKm: 60 },
    })

    expect(parseVehicleProfile({ truck: { heightM: -1 } })).toEqual({})
    expect(parseVehicleProfile({ ebike: { rangeKm: 'sesenta' } })).toEqual({})
    expect(parseVehicleProfile(null)).toEqual({})
  })

  it('rechaza medidas por encima de los límites razonables', () => {
    expect(
      vehicleProfileSchema.safeParse({ truck: { heightM: 9 } }).success,
    ).toBe(false)
    expect(
      vehicleProfileSchema.safeParse({ ebike: { rangeKm: 900 } }).success,
    ).toBe(false)
  })
})
