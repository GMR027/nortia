import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

const guadalajara = { lat: 20.6597, lng: -103.3496, city: 'Guadalajara', state: 'Jalisco' }
const monterrey = { lat: 25.6866, lng: -100.3161, city: 'Monterrey', state: 'Nuevo León' }
const laPaz = { city: 'La Paz', state: 'Baja California Sur' }

function areaFor(lat: number, lng: number) {
  if (lat > 24.8) return monterrey
  if (lat < 22 && lng < -100) return guadalajara
  return laPaz
}

async function mockGeocoding(page: Page) {
  await page.route(
    'https://nominatim.openstreetmap.org/reverse**',
    async (route) => {
      const url = new URL(route.request().url())
      const lat = Number(url.searchParams.get('lat'))
      const lon = Number(url.searchParams.get('lon'))
      const place = areaFor(lat, lon)
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          place_id: 1,
          lat: String(lat),
          lon: String(lon),
          name: place.city,
          display_name: `${place.city}, ${place.state}, México`,
          type: 'city',
          address: {
            city: place.city,
            state: place.state,
            country: 'México',
          },
        }),
      })
    },
  )

  await page.route(
    'https://nominatim.openstreetmap.org/search**',
    async (route) => {
      const query = (
        new URL(route.request().url()).searchParams.get('q') ?? ''
      ).toLowerCase()
      const results = query.includes('monterrey')
        ? [
            {
              place_id: 2,
              lat: String(monterrey.lat),
              lon: String(monterrey.lng),
              name: 'Monterrey',
              display_name: 'Monterrey, Nuevo León, México',
              type: 'city',
              address: {
                city: 'Monterrey',
                state: 'Nuevo León',
                country: 'México',
              },
            },
          ]
        : []
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(results),
      })
    },
  )
}

async function mapCenterDistance(
  page: Page,
  target: { lat: number; lng: number },
): Promise<number> {
  const center = await page.evaluate(() => {
    const map = (
      window as unknown as {
        __nortiaMap?: {
          getCenter: () => { lat: number; lng: number }
        }
      }
    ).__nortiaMap
    if (!map) return null
    return map.getCenter()
  })
  if (!center) return Number.POSITIVE_INFINITY
  return Math.max(
    Math.abs(center.lat - target.lat),
    Math.abs(center.lng - target.lng),
  )
}

async function prepare(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('nortia.locale', 'es')
    localStorage.removeItem('nortia.map.preferences')
  })
}

test('mapa: centra y muestra la ciudad según la ubicación del usuario', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000)
  await prepare(page)
  await mockGeocoding(page)
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({
    latitude: guadalajara.lat,
    longitude: guadalajara.lng,
    accuracy: 10,
  })

  await page.goto('/map')
  await expect(page.getByText('Guadalajara, Jalisco')).toBeVisible({
    timeout: 20_000,
  })
  await expect
    .poll(() => mapCenterDistance(page, guadalajara))
    .toBeLessThan(0.01)
})

test('mapa: el botón de ubicación recentra en el usuario', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000)
  await prepare(page)
  await mockGeocoding(page)
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({
    latitude: guadalajara.lat,
    longitude: guadalajara.lng,
    accuracy: 12,
  })

  await page.goto('/map')
  await expect(page.getByText('Guadalajara, Jalisco')).toBeVisible({
    timeout: 20_000,
  })
  await expect(page.getByTestId('user-marker')).toBeVisible()

  await page.evaluate(() => {
    const map = (
      window as unknown as {
        __nortiaMap?: {
          jumpTo: (view: { center: [number, number]; zoom: number }) => void
        }
      }
    ).__nortiaMap
    map?.jumpTo({ center: [-110.3128, 24.1426], zoom: 8 })
  })
  await expect
    .poll(() => mapCenterDistance(page, guadalajara))
    .toBeGreaterThan(0.5)

  await page.getByRole('button', { name: 'Centrar en mi ubicación' }).click()

  await expect
    .poll(() => mapCenterDistance(page, guadalajara))
    .toBeLessThan(0.01)
  const zoom = await page.evaluate(() => {
    const map = (
      window as unknown as {
        __nortiaMap?: { getZoom: () => number }
      }
    ).__nortiaMap
    return map?.getZoom() ?? 0
  })
  expect(zoom).toBeGreaterThanOrEqual(15)
})

test('mapa: la barra de búsqueda busca un lugar y actualiza la ciudad', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await prepare(page)
  await mockGeocoding(page)

  await page.goto('/map')
  await expect(page.getByText('Nortia', { exact: true })).toBeVisible()

  const search = page.getByRole('combobox', {
    name: 'Buscar un lugar en el mapa',
  })
  await search.fill('Monterrey')

  const option = page.getByRole('option', { name: /Monterrey/ })
  await expect(option).toBeVisible({ timeout: 15_000 })
  await option.click()

  await expect(page.getByText('Monterrey, Nuevo León')).toBeVisible({
    timeout: 15_000,
  })
  await expect(page.getByText('Monterrey', { exact: true })).toBeVisible()
  await expect
    .poll(() => mapCenterDistance(page, monterrey))
    .toBeLessThan(0.01)
})
