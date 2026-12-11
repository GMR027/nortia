import { z } from 'zod'
import {
  EMPTY_VEHICLE_PROFILE,
  type VehicleProfile,
} from './types'

const optionalPositive = (max: number) =>
  z.number().positive().max(max).optional()

export const vehicleProfileSchema = z.object({
  truck: z
    .object({
      heightM: optionalPositive(6),
      weightT: optionalPositive(100),
      widthM: optionalPositive(5),
      lengthM: optionalPositive(30),
    })
    .optional(),
  ebike: z
    .object({
      rangeKm: optionalPositive(500),
    })
    .optional(),
})

export function parseVehicleProfile(value: unknown): VehicleProfile {
  const parsed = vehicleProfileSchema.safeParse(value)

  return parsed.success ? parsed.data : EMPTY_VEHICLE_PROFILE
}

export type VehicleProfileInput = z.infer<typeof vehicleProfileSchema>
