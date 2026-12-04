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
    await use(context)
  },
})

export { expect }
