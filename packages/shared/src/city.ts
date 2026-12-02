import { z } from 'zod'

/**
 * Ciudad inicial de trabajo. Se valida al cargar para que un dato mal escrito
 * no llegue al mapa ni a las rutas.
 */
export const citySchema = z.object({
  name: z.string().min(1),
  state: z.string().min(1),
  country: z.string().min(1),
  countryCode: z.string().length(2),
  center: z.object({
    lng: z.number().min(-180).max(180),
    lat: z.number().min(-90).max(90),
  }),
  timezone: z.string().min(1),
  locale: z.string().min(1),
  measurementSystem: z.enum(['metric', 'imperial']),
})

export type City = z.infer<typeof citySchema>

export const INITIAL_CITY: City = citySchema.parse({
  name: 'La Paz',
  state: 'Baja California Sur',
  country: 'México',
  countryCode: 'MX',
  center: { lng: -110.3128, lat: 24.1426 },
  timezone: 'America/Mazatlan',
  locale: 'es-MX',
  measurementSystem: 'metric',
})
