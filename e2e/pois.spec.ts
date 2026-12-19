import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import {
  clearMailFor,
  createConfirmedUser,
  deleteUser,
  readEnv,
} from './helpers'

const PASSWORD = 'Nortia-local-2026'

type OverpassElement = {
  type: 'node'
  id: number
  lat: number
  lon: number
  tags: Record<string, string>
}

async function mockOverpass(page: Page, elements: OverpassElement[]) {
  const requests: string[] = []

  await page.route('**/api/interpreter**', async (route) => {
    const body = new URLSearchParams(route.request().postData() ?? '').get('data') ?? ''
    requests.push(body)
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ elements }),
    })
  })

  return requests
}

async function prepareGuest(
  page: Page,
  options: { performanceMode?: 'fast' | 'detailed' } = {},
) {
  await page.addInitScript((performanceMode) => {
    localStorage.setItem('nortia.locale', 'es')

    if (!sessionStorage.getItem('nortia.pois.seeded')) {
      localStorage.removeItem('nortia.map.preferences')
      if (performanceMode) {
        localStorage.setItem('nortia.performance.mode', performanceMode)
      } else {
        localStorage.removeItem('nortia.performance.mode')
      }
      sessionStorage.setItem('nortia.pois.seeded', '1')
    }
  }, options.performanceMode)
}

const WALK_SHAPE =
  "ypp`m@lv}kqEaEuEmMaNsGoGsIgIoToQ_VwRgXuSuZiU{Z_VsXcTe[}U{[uUut@{j@g^mXiTsOox@om@sw@gm@yY}To\\wVup@}f@yu@ok@gs@aj@gu@}k@ch@xw@u\\uX}t@mm@iu@cj@qh@fz@gh@xy@yh@tz@yg@by@kh@|y@mh@`z@eh@vy@kHjL"

const baseElements: OverpassElement[] = [
  {
    type: 'node',
    id: 1,
    lat: 24.1426,
    lon: -110.3128,
    tags: {
      amenity: 'fuel',
      name: 'Gasolinera Centro',
      'addr:street': '16 de Septiembre',
      'addr:housenumber': '120',
      'addr:city': 'La Paz',
    },
  },
  {
    type: 'node',
    id: 2,
    lat: 24.2,
    lon: -110.2,
    tags: { amenity: 'hospital', name: 'Hospital General' },
  },
  {
    type: 'node',
    id: 3,
    lat: 24.1,
    lon: -110.3,
    tags: { tourism: 'museum', name: 'Museo de la Ballena' },
  },
]

test('lugares: carga, filtra, abre la ficha y recuerda los filtros', async ({ page }) => {
  test.setTimeout(120_000)

  const requests = await mockOverpass(page, baseElements)
  await prepareGuest(page)

  await page.goto('/map')
  const placesButton = page.getByRole('button', {
    name: 'Abrir filtros de lugares',
  })
  await expect(placesButton).toContainText('2', { timeout: 20_000 })

  expect(
    requests.some(
      (body) => body.includes('amenity"="fuel"') && body.includes('amenity"="hospital"'),
    ),
  ).toBe(true)

  await placesButton.click()
  await expect(
    page.getByRole('heading', { name: 'Filtros de lugares' }),
  ).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Gasolinera' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Hospital' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Museo' })).not.toBeChecked()

  await page.getByRole('checkbox', { name: 'Museo' }).check()
  await expect(placesButton).toContainText('3', { timeout: 20_000 })

  await expect
    .poll(async () =>
      page.evaluate(() => {
        const prefs = JSON.parse(
          localStorage.getItem('nortia.map.preferences') ?? '{}',
        ) as { activeLayers?: string[] }
        return prefs.activeLayers
      }),
    )
    .toEqual(expect.arrayContaining(['gas_station', 'hospital', 'museum']))

  await page.getByRole('checkbox', { name: 'Hospital' }).uncheck()
  await expect(placesButton).toContainText('2', { timeout: 20_000 })

  await expect
    .poll(
      () =>
        requests.some(
          (body) =>
            body.includes('amenity"="fuel"') &&
            body.includes('tourism"="museum"') &&
            !body.includes('amenity"="hospital"'),
        ),
      { timeout: 20_000 },
    )
    .toBe(true)

  await page.getByRole('button', { name: 'Ver el mapa' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  const canvas = await page.locator('.maplibregl-canvas').boundingBox()
  expect(canvas).not.toBeNull()
  await page.mouse.click(
    (canvas?.x ?? 0) + (canvas?.width ?? 0) / 2,
    (canvas?.y ?? 0) + (canvas?.height ?? 0) / 2,
  )

  await expect(
    page.getByRole('heading', { name: 'Gasolinera Centro' }),
  ).toBeVisible()
  await expect(page.getByText('16 de Septiembre 120, La Paz')).toBeVisible()
  await expect(page.getByText('Gasolinera', { exact: true })).toBeVisible()

  const card = page.locator('[aria-labelledby="poi-card-title"]')
  await card.getByRole('button', { name: 'Guardar lugar', exact: true }).click()
  const prompt = page.getByRole('dialog')
  await expect(
    prompt.getByRole('heading', { name: 'Crea una cuenta gratis' }),
  ).toBeVisible()
  await prompt.getByRole('button', { name: 'Seguir explorando' }).click()
  await expect(prompt).toBeHidden()

  await page.reload()
  await expect(placesButton).toContainText('2', { timeout: 20_000 })
  await placesButton.click()
  await expect(page.getByRole('checkbox', { name: 'Gasolinera' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Hospital' })).not.toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Museo' })).toBeChecked()
})

test('lugares: los grupos se abren al acercarse y el mapa se actualiza', async ({
  page,
}) => {
  test.setTimeout(120_000)

  const requests = await mockOverpass(page, [
    {
      type: 'node',
      id: 11,
      lat: 24.1426,
      lon: -110.3128,
      tags: { amenity: 'fuel', name: 'Gasolinera A' },
    },
    {
      type: 'node',
      id: 12,
      lat: 24.1436,
      lon: -110.3118,
      tags: { amenity: 'fuel', name: 'Gasolinera B' },
    },
    {
      type: 'node',
      id: 13,
      lat: 24.1416,
      lon: -110.3138,
      tags: { amenity: 'hospital', name: 'Hospital C' },
    },
  ])
  await prepareGuest(page)

  await page.goto('/map')
  const placesButton = page.getByRole('button', {
    name: 'Abrir filtros de lugares',
  })
  await expect(placesButton).toContainText('3', { timeout: 20_000 })

  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const map = (window as unknown as { __nortiaMap?: { querySourceFeatures: (id: string) => Array<{ properties?: Record<string, unknown> }> } }).__nortiaMap
          if (!map) return 0
          return map
            .querySourceFeatures('nortia-pois')
            .filter((feature) => feature.properties?.cluster).length
        }),
      { timeout: 20_000 },
    )
    .toBeGreaterThan(0)

  // Bajo carga, el mapa puede seguir animándose cuando calculamos la posición
  // del clúster; un clic durante el movimiento puede caer fuera del grupo.
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const map = (window as unknown as {
            __nortiaMap?: { isMoving: () => boolean }
          }).__nortiaMap
          return map ? !map.isMoving() : false
        }),
      { timeout: 20_000 },
    )
    .toBe(true)
  await page.waitForTimeout(300)

  let cluster: { x: number; y: number } | null = null
  for (let attempt = 0; attempt < 20 && !cluster; attempt += 1) {
    cluster = await page.evaluate(() => {
      const map = (window as unknown as {
        __nortiaMap?: {
          querySourceFeatures: (id: string) => Array<{
            type: string
            properties?: Record<string, unknown>
            geometry: { type: string; coordinates: [number, number] }
          }>
          project: (coordinates: [number, number]) => { x: number; y: number }
        }
      }).__nortiaMap
      if (!map) return null

      const feature = map
        .querySourceFeatures('nortia-pois')
        .find((item) => item.properties?.cluster)
      if (!feature || feature.geometry.type !== 'Point') return null

      const point = map.project(feature.geometry.coordinates)
      return { x: point.x, y: point.y }
    })
    if (!cluster) await page.waitForTimeout(250)
  }

  expect(cluster).not.toBeNull()
  const zoomBefore = await page.evaluate(
    () =>
      (window as unknown as { __nortiaMap: { getZoom: () => number } }).__nortiaMap.getZoom(),
  )

  await page.mouse.click(cluster!.x, cluster!.y)
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (window as unknown as { __nortiaMap: { getZoom: () => number } }).__nortiaMap.getZoom(),
        ),
      { timeout: 30_000 },
    )
    .toBeGreaterThan(zoomBefore + 2)

  // Esperamos a que termine la precarga de la zona vecina y comprobamos que
  // un desplazamiento pequeño se resuelve desde la caché espacial.
  await page.waitForTimeout(2_000)
  const requestsBeforeDrag = requests.length
  const canvas = await page.locator('.maplibregl-canvas').boundingBox()
  expect(canvas).not.toBeNull()

  const centerX = (canvas?.x ?? 0) + (canvas?.width ?? 0) / 2
  const centerY = (canvas?.y ?? 0) + (canvas?.height ?? 0) / 2
  await page.mouse.move(centerX, centerY)
  await page.mouse.down()
  await page.mouse.move(centerX + 80, centerY + 50, { steps: 6 })
  await page.mouse.up()

  await page.waitForTimeout(1_500)
  expect(requests).toHaveLength(requestsBeforeDrag)
  await expect(placesButton).toContainText('3')
})

test('lugares: el perfil rápido limita a 50 y el detallado llega a 60', async ({ page }) => {
  test.setTimeout(120_000)

  const elements: OverpassElement[] = Array.from({ length: 60 }, (_, index) => ({
    type: 'node' as const,
    id: 100 + index,
    lat: 24.13 + (index % 10) * 0.0015,
    lon: -110.32 + Math.floor(index / 10) * 0.0014,
    tags: { amenity: 'fuel', name: `Gasolinera ${index + 1}` },
  }))
  const requests = await mockOverpass(page, elements)
  await prepareGuest(page, { performanceMode: 'fast' })

  await page.goto('/map')
  const placesButton = page.getByRole('button', {
    name: 'Abrir filtros de lugares',
  })
  await expect(placesButton).toContainText('50', { timeout: 20_000 })
  expect(requests.some((body) => body.includes('out center tags 150'))).toBe(true)

  await page.evaluate(() => {
    localStorage.setItem('nortia.performance.mode', 'detailed')
  })
  await page.reload()

  await expect(placesButton).toContainText('60', { timeout: 20_000 })
  await expect
    .poll(
      () => requests.some((body) => body.includes('out center tags 450')),
      { timeout: 20_000 },
    )
    .toBe(true)
})

test('lugares: la cuenta guarda los filtros en active_layers', async ({ page }) => {
  test.setTimeout(120_000)
  const email = `pois-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await mockOverpass(page, baseElements)

    await page.addInitScript(() => {
      localStorage.setItem('nortia.locale', 'es')
      localStorage.removeItem('nortia.map.preferences')
    })

    await page.goto('/login')
    await page.getByLabel('Correo electrónico').fill(email)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })

    const placesButton = page.getByRole('button', {
      name: 'Abrir filtros de lugares',
    })
    await expect(placesButton).toContainText('2', { timeout: 20_000 })
    await placesButton.click()
    await page.getByRole('checkbox', { name: 'Museo' }).check()
    await expect(placesButton).toContainText('3', { timeout: 20_000 })

    const env = readEnv()
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY
    const headers = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    }

    await expect
      .poll(async () => {
        const rows = await (
          await fetch(
            `${env.SUPABASE_URL}/rest/v1/user_settings?select=active_layers&user_id=eq.${userId}`,
            { headers },
          )
        ).json()
        return rows[0]?.active_layers
      })
      .toEqual(expect.arrayContaining(['gas_station', 'hospital', 'museum']))

    await page.reload()
    await expect(placesButton).toContainText('3', { timeout: 20_000 })
    await placesButton.click()
    await expect(page.getByRole('checkbox', { name: 'Museo' })).toBeChecked()
  } finally {
    if (userId) await deleteUser(userId)
    await clearMailFor(email)
  }
})

test('lugares: calcula ruta desde la ficha de un lugar y desde un punto marcado', async ({
  page,
}) => {
  test.setTimeout(120_000)

  await mockOverpass(page, baseElements)
  await prepareGuest(page)

  await page.goto('/map')
  const placesButton = page.getByRole('button', {
    name: 'Abrir filtros de lugares',
  })
  await expect(placesButton).toContainText('2', { timeout: 20_000 })

  const canvas = await page.locator('.maplibregl-canvas').boundingBox()
  expect(canvas).not.toBeNull()
  const centerX = (canvas?.x ?? 0) + (canvas?.width ?? 0) / 2
  const centerY = (canvas?.y ?? 0) + (canvas?.height ?? 0) / 2

  await page.mouse.click(centerX, centerY)
  await expect(
    page.getByRole('heading', { name: 'Gasolinera Centro' }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Calcular ruta', exact: true }).click()
  const planner = page.getByRole('dialog', { name: 'Planifica tu ruta' })
  await expect(planner).toBeVisible()
  await expect(planner.getByRole('combobox', { name: 'Buscar Destino' })).toHaveValue('Gasolinera Centro')
  await planner.getByRole('button', { name: 'Cerrar planificador' }).click()
  await expect(planner).toBeHidden()

  await page.mouse.click(
    (canvas?.x ?? 0) + (canvas?.width ?? 0) * 0.72,
    (canvas?.y ?? 0) + (canvas?.height ?? 0) * 0.72,
  )
  await expect(page.getByText('Punto seleccionado')).toBeVisible()
  await page.getByRole('button', { name: 'Calcular ruta', exact: true }).click()
  await expect(planner).toBeVisible()
  await expect(planner.getByRole('combobox', { name: 'Buscar Destino' })).toHaveValue('Punto seleccionado')
})

test('lugares: al calcular ruta usa la ubicación actual como origen', async ({
  page,
}) => {
  test.setTimeout(120_000)

  await mockOverpass(page, baseElements)
  await prepareGuest(page)

  const routeRequests: Array<Record<string, unknown>> = []
  await page.route('**/valhalla/route**', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}') as Record<
      string,
      unknown
    >
    routeRequests.push(body)

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        trip: {
          locations: [
            { lat: 24.15, lon: -110.3 },
            { lat: 24.1426, lon: -110.3128 },
          ],
          legs: [
            {
              shape: WALK_SHAPE,
              summary: { length: 1.2, time: 900 },
            },
          ],
          summary: { length: 1.2, time: 900 },
        },
      }),
    })
  })

  await page.context().grantPermissions(['geolocation'])
  await page.context().setGeolocation({
    latitude: 24.15,
    longitude: -110.3,
    accuracy: 8,
  })

  await page.goto('/map')
  const placesButton = page.getByRole('button', {
    name: 'Abrir filtros de lugares',
  })
  await expect(placesButton).toContainText('2', { timeout: 20_000 })

  // El mapa se centra en la ubicación actual; proyectamos la gasolinera para
  // pulsarla aunque ya no quede en el centro de la pantalla.
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const map = (
          window as unknown as {
            __nortiaMap?: {
              getCenter: () => { lat: number; lng: number }
              isMoving?: () => boolean
            }
          }
        ).__nortiaMap
        if (!map || map.isMoving?.()) return Number.POSITIVE_INFINITY
        const center = map.getCenter()
        return Math.max(
          Math.abs(center.lat - 24.15),
          Math.abs(center.lng - -110.3),
        )
      }),
    )
    .toBeLessThan(0.001)

  const canvas = await page.locator('.maplibregl-canvas').boundingBox()
  expect(canvas).not.toBeNull()
  const poiPoint = await page.evaluate(() => {
    const map = (
      window as unknown as {
        __nortiaMap?: {
          project: (coordinates: [number, number]) => { x: number; y: number }
        }
      }
    ).__nortiaMap
    if (!map) return null
    const point = map.project([-110.3128, 24.1426])
    return { x: point.x, y: point.y }
  })
  expect(poiPoint).not.toBeNull()
  await page.mouse.click(
    (canvas?.x ?? 0) + (poiPoint?.x ?? 0),
    (canvas?.y ?? 0) + (poiPoint?.y ?? 0),
  )
  await expect(
    page.getByRole('heading', { name: 'Gasolinera Centro' }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Calcular ruta', exact: true }).click()
  const planner = page.getByRole('dialog', { name: 'Planifica tu ruta' })
  await expect(planner).toBeVisible()
  await expect(
    planner.getByRole('combobox', { name: 'Buscar Origen' }),
  ).toHaveValue('Mi ubicación')
  await expect(
    planner.getByRole('combobox', { name: 'Buscar Destino' }),
  ).toHaveValue('Gasolinera Centro')

  await expect(planner.getByText('15 min')).toBeVisible({ timeout: 15_000 })

  expect(routeRequests).toHaveLength(1)
  const locations = routeRequests[0]?.locations as Array<{
    lat: number
    lon: number
  }>
  expect(locations[0].lat).toBeCloseTo(24.15, 3)
  expect(locations[0].lon).toBeCloseTo(-110.3, 3)
  expect(locations[1].lat).toBeCloseTo(24.1426, 3)
  expect(locations[1].lon).toBeCloseTo(-110.3128, 3)
})
