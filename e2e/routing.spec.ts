import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

const WALK_SHAPE =
  "ypp`m@lv}kqEaEuEmMaNsGoGsIgIoToQ_VwRgXuSuZiU{Z_VsXcTe[}U{[uUut@{j@g^mXiTsOox@om@sw@gm@yY}To\\wVup@}f@yu@ok@gs@aj@gu@}k@ch@xw@u\\uX}t@mm@iu@cj@qh@fz@gh@xy@yh@tz@yg@by@kh@|y@mh@`z@eh@vy@kHjL"

const CAR_SHAPE =
  "ypp`m@lv}kqEaEuEmMaNsGoGsg@ty@lOvLrQtMhPjNqUf_@cQhYaUf_@iQfZqTv]_S`[eSf]eTr\\_Sd\\gRn[sTx]cSf]kO~UuXdc@mf@bz@oh@nz@cg@by@wh@b{@}Tt_@sQdY{g@dz@qu@aj@{t@mk@ww@}l@ub@y^{O{N}e@y_Ael@__Amr@kr@cY}VgEiEwCyBiCmByBoAwBcAeCcAq^aL}_@yL_QwFyFkBuV}Had@{N_y@sW}k@kSgUiIeM{EmAo@oAu@u@k@m@c@oC}CmQcUkH_KmFeIgDwF}CaGuFgLkAiC_BmDaEyJcKwVmCeGcOo\\aM{XO[qOuZ}FoKgS_]fc@ur@jWwa@p@eA|Uw_@hAgBxg@cy@fh@}y@|^ml@"

const BIKE_SHAPE =
  "ypp`m@lv}kqEaEuEmMaNsGoGsIgIoToQ_VwR_i@b|@eg@py@ug@dz@ih@d{@cg@jy@mEeDoUeQmXuSsY{ToZuUqZmVcZ{T{Y_U{Z_Uut@{k@c]}W}V{R{ToPo`@wY{u@kl@mr@ak@eYcTy[gVgt@ck@mw@wk@s]iXeOeL_U}P}MgKih@xy@eh@ry@yg@vy@{i@ny@uu@ml@|^ml@"

const center = { lat: 24.1426, lon: -110.3128, lng: -110.3128 }
const malecon = { lat: 24.162, lon: -110.309, lng: -110.309 }
const airport = { lat: 24.0727, lon: -110.3625, lng: -110.3625 }

const walkTrip = {
  locations: [
    { lat: center.lat, lon: center.lon },
    { lat: malecon.lat, lon: malecon.lon },
  ],
  legs: [
    {
      shape: WALK_SHAPE,
      summary: { length: 2.938, time: 2088.298 },
      elevation_interval: 30,
      elevation: [10, 20, 15, 25],
    },
  ],
  summary: { length: 2.938, time: 2088.298 },
}

const carTrip = {
  locations: [
    { lat: center.lat, lon: center.lon },
    { lat: malecon.lat, lon: malecon.lon },
  ],
  legs: [
    {
      shape: CAR_SHAPE,
      summary: { length: 4.54, time: 286.977 },
    },
  ],
  summary: { length: 4.54, time: 286.977 },
}

const carAlternativeTrip = {
  locations: [
    { lat: center.lat, lon: center.lon },
    { lat: malecon.lat, lon: malecon.lon },
  ],
  legs: [
    {
      shape: BIKE_SHAPE,
      summary: { length: 5.2, time: 420 },
    },
  ],
  summary: { length: 5.2, time: 420 },
}

const optimizedTrip = {
  locations: [
    { lat: center.lat, lon: center.lon },
    { lat: malecon.lat, lon: malecon.lon },
    { lat: airport.lat, lon: airport.lon },
  ],
  legs: [
    {
      shape: WALK_SHAPE,
      summary: { length: 6.2, time: 720 },
      elevation_interval: 30,
      elevation: [10, 20, 15, 25, 30],
    },
  ],
  summary: { length: 6.2, time: 720 },
}

const optimizedTollsTrip = {
  locations: optimizedTrip.locations,
  legs: [
    {
      shape: CAR_SHAPE,
      summary: { length: 7, time: 900 },
    },
  ],
  summary: { length: 7, time: 900 },
}

type RouteRequest = {
  kind: 'route' | 'optimized'
  body: Record<string, unknown>
}

function nominatimResult(
  id: number,
  lat: number,
  lng: number,
  name: string,
  type: string,
) {
  return {
    place_id: id,
    lat: String(lat),
    lon: String(lng),
    name,
    display_name: `${name}, La Paz, Baja California Sur, México`,
    type,
    address: {
      city: 'La Paz',
      state: 'Baja California Sur',
      country: 'México',
    },
  }
}

async function mockRouting(page: Page): Promise<RouteRequest[]> {
  const requests: RouteRequest[] = []

  await page.route(
    'https://nominatim.openstreetmap.org/search**',
    async (route) => {
      const url = new URL(route.request().url())
      const query = (url.searchParams.get('q') ?? '').toLowerCase()
      let results: unknown[] = []

      if (query.includes('aeropuerto')) {
        results = [
          nominatimResult(
            3,
            airport.lat,
            airport.lng,
            'Aeropuerto Internacional de La Paz',
            'aerodrome',
          ),
        ]
      } else if (query.includes('malec')) {
        results = [
          nominatimResult(2, malecon.lat, malecon.lng, 'Malecón', 'road'),
        ]
      } else {
        results = [nominatimResult(1, center.lat, center.lng, 'La Paz', 'city')]
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(results),
      })
    },
  )

  await page.route(
    'https://nominatim.openstreetmap.org/reverse**',
    async (route) => {
      const url = new URL(route.request().url())
      const lat = url.searchParams.get('lat') ?? '0'
      const lon = url.searchParams.get('lon') ?? '0'

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          place_id: 10,
          lat,
          lon,
          name: 'Punto elegido',
          display_name: 'Punto elegido, La Paz, Baja California Sur, México',
          type: 'house',
          address: {
            city: 'La Paz',
            state: 'Baja California Sur',
            country: 'México',
          },
        }),
      })
    },
  )

  await page.route('**/valhalla/optimized_route**', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}') as Record<
      string,
      unknown
    >
    requests.push({ kind: 'optimized', body })

    const costing = body.costing_options as
      | { auto?: { use_tolls?: number } }
      | undefined
    const trip =
      costing?.auto?.use_tolls === 0 ? optimizedTollsTrip : optimizedTrip

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ trip }),
    })
  })

  await page.route('**/valhalla/route**', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}') as Record<
      string,
      unknown
    >
    requests.push({ kind: 'route', body })

    const response =
      body.costing === 'auto' && body.alternates === 2
        ? { trip: carTrip, alternates: [{ trip: carAlternativeTrip }] }
        : body.costing === 'auto'
          ? { trip: carTrip }
          : { trip: walkTrip }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(response),
    })
  })

  return requests
}

async function prepare(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('nortia.locale', 'es')
    localStorage.removeItem('nortia.map.preferences')
  })
}

async function lineColor(page: Page) {
  return page.evaluate(() => {
    const map = (
      window as unknown as {
        __nortiaMap?: {
          getPaintProperty: (layer: string, property: string) => unknown
        }
      }
    ).__nortiaMap

    return map?.getPaintProperty('route', 'line-color') ?? null
  })
}

async function routeFeatureCount(page: Page) {
  return page.evaluate(() => {
    const map = (
      window as unknown as {
        __nortiaMap?: {
          querySourceFeatures: (source: string) => unknown[]
        }
      }
    ).__nortiaMap

    return map?.querySourceFeatures('route').length ?? 0
  })
}

async function chooseStop(page: Page, label: string, value: string, option: RegExp) {
  const dialog = page.getByRole('dialog', { name: 'Planifica tu ruta' })
  const field = dialog.getByRole('combobox', { name: label })
  await field.fill(value)
  await dialog.getByRole('option', { name: option }).click()
}

test('rutas: a pie en verde, añadir parada y evitar peajes', async ({
  page,
}) => {
  test.setTimeout(180_000)
  await prepare(page)
  const requests = await mockRouting(page)

  await page.goto('/map')
  await page.getByRole('button', { name: 'Ruta' }).click()

  const dialog = page.getByRole('dialog', { name: 'Planifica tu ruta' })
  await expect(dialog).toBeVisible()

  await chooseStop(page, 'Buscar Origen', 'La Paz', /La Paz/)
  await chooseStop(page, 'Buscar Destino', 'Malecón', /Malecón/)
  await dialog.getByRole('button', { name: 'Calcular ruta' }).click()

  const summary = dialog.locator('#route-summary-panel')
  await expect(summary.getByText('35 min')).toBeVisible()
  await expect(summary.getByText('2.9 km')).toBeVisible()
  await expect(summary.getByText('+20 m')).toBeVisible()
  await expect.poll(() => lineColor(page)).toBe('#2f9e6f')
  await expect.poll(() => routeFeatureCount(page)).toBeGreaterThan(0)

  const firstRoute = requests.find((request) => request.kind === 'route')
  const dateTime = firstRoute?.body.date_time as
    | { type: number; value: string }
    | undefined
  expect(dateTime?.type).toBe(1)
  expect(dateTime?.value).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)

  await dialog.getByRole('button', { name: 'Añadir parada' }).click()
  await chooseStop(
    page,
    'Buscar Parada 1',
    'Aeropuerto',
    /Aeropuerto/,
  )

  await expect(summary.getByText('12 min')).toBeVisible({ timeout: 10_000 })
  const optimized = requests.filter((request) => request.kind === 'optimized')
  expect(optimized.length).toBeGreaterThan(0)
  expect(optimized.at(-1)?.body.locations).toHaveLength(3)
  expect(optimized.at(-1)?.body.costing).toBe('pedestrian')

  await dialog.getByRole('button', { name: 'Auto' }).click()
  await expect.poll(() => lineColor(page)).toBe('#1d4ed8')

  const avoidTolls = dialog.getByRole('checkbox', { name: 'Evitar peajes' })
  await dialog.getByText('Evitar peajes', { exact: true }).click()
  await expect(avoidTolls).toBeChecked()

  await expect(summary.getByText('15 min')).toBeVisible({ timeout: 10_000 })
  const lastOptimized = requests
    .filter((request) => request.kind === 'optimized')
    .at(-1)
  expect(
    (lastOptimized?.body.costing_options as { auto?: { use_tolls?: number } })
      ?.auto?.use_tolls,
  ).toBe(0)
})

test('rutas: marca el origen directamente en el mapa', async ({ page }) => {
  test.setTimeout(120_000)
  await prepare(page)
  const requests = await mockRouting(page)

  await page.goto('/map')
  await page.getByRole('button', { name: 'Ruta' }).click()

  const dialog = page.getByRole('dialog', { name: 'Planifica tu ruta' })
  await dialog
    .getByRole('button', { name: 'Elegir Origen en el mapa' })
    .click()

  await expect(
    page.getByText('Toca el mapa para elegir Origen.'),
  ).toBeVisible()

  // A la derecha del panel, que tapa la parte izquierda del mapa.
  await page.mouse.click(700, 300)

  await expect(
    page.getByText('Toca el mapa para elegir Origen.'),
  ).toBeHidden()
  await expect(
    dialog.getByRole('combobox', { name: 'Buscar Origen' }),
  ).toHaveValue('Punto elegido')

  await chooseStop(page, 'Buscar Destino', 'Malecón', /Malecón/)
  await dialog.getByRole('button', { name: 'Calcular ruta' }).click()

  const summary = dialog.locator('#route-summary-panel')
  await expect(summary.getByText('35 min')).toBeVisible()

  const routeRequest = requests.find((request) => request.kind === 'route')
  const locations = routeRequest?.body.locations as
    | Array<{ lat: number; lon: number }>
    | undefined

  expect(locations).toHaveLength(2)
  expect(locations?.[0]?.lat).not.toBeCloseTo(center.lat, 4)
})

test('rutas: usa mi ubicación como origen', async ({ page, context }) => {
  test.setTimeout(120_000)
  await prepare(page)
  const requests = await mockRouting(page)
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({
    latitude: center.lat,
    longitude: center.lon,
    accuracy: 8,
  })

  await page.goto('/map')
  await page.getByRole('button', { name: 'Ruta' }).click()

  const dialog = page.getByRole('dialog', { name: 'Planifica tu ruta' })
  await dialog
    .getByRole('button', { name: 'Usar mi ubicación' })
    .click()

  await expect(
    dialog.getByRole('combobox', { name: 'Buscar Origen' }),
  ).toHaveValue('Mi ubicación')

  await chooseStop(page, 'Buscar Destino', 'Malecón', /Malecón/)
  await dialog.getByRole('button', { name: 'Calcular ruta' }).click()

  const summary = dialog.locator('#route-summary-panel')
  await expect(summary.getByText('35 min')).toBeVisible()

  const routeRequest = requests.find((request) => request.kind === 'route')
  const locations = routeRequest?.body.locations as
    | Array<{ lat: number; lon: number }>
    | undefined
  expect(locations?.[0]?.lat).toBeCloseTo(center.lat, 4)
  expect(locations?.[0]?.lon).toBeCloseTo(center.lon, 4)
})

test('rutas: alternativas en auto', async ({ page }) => {
  test.setTimeout(120_000)
  await prepare(page)
  const requests = await mockRouting(page)

  await page.goto('/map')
  await page.getByRole('button', { name: 'Ruta' }).click()

  const dialog = page.getByRole('dialog', { name: 'Planifica tu ruta' })
  await chooseStop(page, 'Buscar Origen', 'La Paz', /La Paz/)
  await chooseStop(page, 'Buscar Destino', 'Malecón', /Malecón/)
  await dialog.getByRole('button', { name: 'Auto' }).click()
  await dialog.getByRole('button', { name: 'Calcular ruta' }).click()

  const summary = dialog.locator('#route-summary-panel')
  await expect(summary.getByText('5 min')).toBeVisible()
  await expect(dialog.getByRole('tab', { name: /Ruta 1/ })).toBeVisible()
  await expect(dialog.getByRole('tab', { name: /Ruta 2/ })).toBeVisible()

  await dialog.getByRole('tab', { name: /Ruta 2/ }).click()
  await expect(summary.getByText('7 min')).toBeVisible()
  await expect.poll(() => lineColor(page)).toBe('#1d4ed8')

  const routeRequest = requests.find((request) => request.kind === 'route')
  expect(routeRequest?.body.alternates).toBe(2)
})
