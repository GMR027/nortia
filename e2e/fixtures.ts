import { expect, test as base } from '@playwright/test'

/**
 * Las pruebas no dependen de Overpass: por defecto respondemos sin lugares.
 * Los tests de POIs registran su propia ruta y toman prioridad.
 */
export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route('**/api/interpreter**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ elements: [] }),
      })
    })
    await context.route(
      'https://nominatim.openstreetmap.org/reverse**',
      async (route) => {
        const url = new URL(route.request().url())
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            place_id: 900000,
            lat: url.searchParams.get('lat') ?? '24.1426',
            lon: url.searchParams.get('lon') ?? '-110.3128',
            name: 'La Paz',
            display_name: 'La Paz, Baja California Sur, México',
            type: 'city',
            address: {
              city: 'La Paz',
              state: 'Baja California Sur',
              country: 'México',
            },
          }),
        })
      },
    )
    await use(context)
  },
})

export { expect }
