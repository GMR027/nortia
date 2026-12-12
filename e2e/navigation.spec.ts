import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

const WALK_SHAPE =
  "ypp`m@lv}kqEaEuEmMaNsGoGsIgIoToQ_VwRgXuSuZiU{Z_VsXcTe[}U{[uUut@{j@g^mXiTsOox@om@sw@gm@yY}To\\wVup@}f@yu@ok@gs@aj@gu@}k@ch@xw@u\\uX}t@mm@iu@cj@qh@fz@gh@xy@yh@tz@yg@by@kh@|y@mh@`z@eh@vy@kHjL"

const start = { lat: 24.1426, lng: -110.3128 }
const end = { lat: 24.162, lng: -110.309 }

const trip = {
  locations: [
    { lat: start.lat, lon: start.lng, name: 'Origen' },
    { lat: end.lat, lon: end.lng, name: 'Destino' },
  ],
  legs: [
    {
      shape: WALK_SHAPE,
      summary: { length: 2.938, time: 2088.298 },
      maneuvers: [
        {
          type: 1,
          instruction: 'Camina por Isabel la Católica.',
          verbal_pre_transition_instruction:
            'Camina por Isabel la Católica. Después gira a la derecha.',
          time: 200,
          begin_shape_index: 0,
          end_shape_index: 4,
          street_names: ['Isabel la Católica'],
        },
        {
          type: 10,
          instruction: 'Gira a la derecha en Malecón.',
          verbal_pre_transition_instruction: 'Gira a la derecha en Malecón.',
          time: 1888,
          begin_shape_index: 4,
          end_shape_index: 30,
          begin_street_names: ['Isabel la Católica'],
          street_names: ['Malecón'],
        },
        {
          type: 4,
          instruction: 'Has llegado a tu destino.',
          time: 0,
          begin_shape_index: 35,
          end_shape_index: 35,
        },
      ],
    },
  ],
  summary: { length: 2.938, time: 2088.298 },
}

async function mockPlanner(page: Page) {
  await page.route(
    'https://nominatim.openstreetmap.org/search**',
    async (route) => {
      const url = new URL(route.request().url())
      const query = (url.searchParams.get('q') ?? '').toLowerCase()

      const result = query.includes('malec')
        ? {
            place_id: 2,
            lat: String(end.lat),
            lon: String(end.lng),
            name: 'Malecón',
            display_name: 'Malecón, La Paz, Baja California Sur, México',
            type: 'road',
            address: {
              city: 'La Paz',
              state: 'Baja California Sur',
              country: 'México',
            },
          }
        : {
            place_id: 1,
            lat: String(start.lat),
            lon: String(start.lng),
            name: 'La Paz',
            display_name: 'La Paz, Baja California Sur, México',
            type: 'city',
            address: {
              city: 'La Paz',
              state: 'Baja California Sur',
              country: 'México',
            },
          }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([result]),
      })
    },
  )

  await page.route('**/valhalla/route**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ trip }),
    })
  })
}

async function prepare(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('nortia.locale', 'es')
    localStorage.removeItem('nortia.map.preferences')

    const store = window as unknown as { __nortiaSpoken?: string[] }
    store.__nortiaSpoken = []

    if ('speechSynthesis' in window) {
      window.speechSynthesis.speak = (utterance) => {
        store.__nortiaSpoken?.push(utterance.text)
      }
      window.speechSynthesis.cancel = () => {}
    }
  })
}

async function setLocation(page: Page, lat: number, lng: number) {
  await page.context().setGeolocation({
    latitude: lat,
    longitude: lng,
    accuracy: 5,
  })
}

async function setFakeLocation(page: Page, lat: number, lng: number) {
  await page.evaluate(
    ({ nextLat, nextLng }) => {
      ;(
        window as unknown as {
          __setFakeGeo?: (lat: number, lng: number) => void
        }
      ).__setFakeGeo?.(nextLat, nextLng)
    },
    { nextLat: lat, nextLng: lng },
  )
}

const navigationSession = {
  trip,
  mode: 'walk',
  language: 'es',
  stops: [],
  createdAt: Date.now(),
}

async function seedNavigation(
  page: Page,
  lat: number,
  lng: number,
  options: { fakeGeo?: boolean } = {},
) {
  await prepare(page)
  await page.addInitScript((value) => {
    sessionStorage.setItem(
      'nortia.navigation.session',
      JSON.stringify(value),
    )
  }, navigationSession)

  if (options.fakeGeo) {
    await page.addInitScript(
      ({ initialLat, initialLng }) => {
        let current = { lat: initialLat, lng: initialLng }
        let nextId = 1
        const watchers = new Map<
          number,
          (position: GeolocationPosition) => void
        >()

        const makePosition = (): GeolocationPosition => ({
          coords: {
            latitude: current.lat,
            longitude: current.lng,
            accuracy: 5,
            altitude: null,
            altitudeAccuracy: null,
            heading: null,
            speed: 0,
          },
          timestamp: Date.now(),
        })

        const fake = {
          watchPosition: (
            success: (position: GeolocationPosition) => void,
          ) => {
            const id = nextId
            nextId += 1
            watchers.set(id, success)
            success(makePosition())
            return id
          },
          clearWatch: (id: number) => {
            watchers.delete(id)
          },
          getCurrentPosition: (
            success: (position: GeolocationPosition) => void,
          ) => {
            success(makePosition())
          },
        }

        Object.defineProperty(navigator, 'geolocation', {
          configurable: true,
          value: fake,
        })

        ;(
          window as unknown as {
            __setFakeGeo?: (lat: number, lng: number) => void
          }
        ).__setFakeGeo = (lat, lng) => {
          current = { lat, lng }
          for (const watcher of watchers.values()) watcher(makePosition())
        }
      },
      { initialLat: lat, initialLng: lng },
    )
  } else {
    await page.context().grantPermissions(['geolocation'])
    await setLocation(page, lat, lng)
  }

  await page.goto('/navigate')
  await expect(
    page.getByText('Gira a la derecha en Malecón.'),
  ).toBeVisible()
}

async function openFromPlanner(page: Page) {
  await page.goto('/map')
  await page.getByRole('button', { name: 'Ruta' }).click()

  const dialog = page.getByRole('dialog', { name: 'Planifica tu ruta' })
  const origin = dialog.getByRole('combobox', { name: 'Buscar Origen' })
  await origin.fill('La Paz')
  await dialog.getByRole('option', { name: /La Paz/ }).click()

  const destination = dialog.getByRole('combobox', { name: 'Buscar Destino' })
  await destination.fill('Malecón')
  await dialog.getByRole('option', { name: /Malecón/ }).click()

  await dialog.getByRole('button', { name: 'Calcular ruta' }).click()
  await expect(dialog.getByText('35 min')).toBeVisible()
  await dialog.getByRole('button', { name: 'Iniciar navegación' }).click()
  await expect(page).toHaveURL(/\/navigate$/)
}

test('navegación: cámara, voz, 2D/3D y volver a seguir', async ({ page }) => {
  test.setTimeout(180_000)
  await prepare(page)
  await mockPlanner(page)
  await page.context().grantPermissions(['geolocation'])
  await setLocation(page, start.lat, start.lng)

  await openFromPlanner(page)

  const map = () =>
    page.evaluate(() => {
      const instance = (
        window as unknown as {
          __nortiaNavigationMap?: {
            getCenter: () => { lat: number; lng: number }
            getPitch: () => number
            getBearing: () => number
            querySourceFeatures: (source: string) => unknown[]
          }
        }
      ).__nortiaNavigationMap

      if (!instance) return null
      return {
        center: instance.getCenter(),
        pitch: instance.getPitch(),
        bearing: instance.getBearing(),
        routeFeatures: instance.querySourceFeatures('route').length,
      }
    })

  await expect(
    page.getByRole('progressbar', { name: 'Progreso de la ruta' }),
  ).toBeVisible()
  await expect(
    page.getByText('Gira a la derecha en Malecón.'),
  ).toBeVisible()
  await expect(
    page.getByText('Navegación activa, consumo alto de batería.'),
  ).toBeVisible()



  await expect
    .poll(async () => {
      const current = await map()
      if (!current) return 999
      return Math.max(
        Math.abs(current.center.lat - start.lat),
        Math.abs(current.center.lng - start.lng),
      )
    })
    .toBeLessThan(0.001)

  await expect
    .poll(async () => {
      const current = await map()
      return current?.pitch ?? 0
    })
    .toBeGreaterThan(40)

  await expect
    .poll(async () => {
      const current = await map()
      return current?.routeFeatures ?? 0
    })
    .toBeGreaterThan(0)

  await setLocation(page, start.lat + 0.0003, start.lng + 0.0002)
  await expect
    .poll(async () => {
      const current = await map()
      return current?.bearing ?? 0
    })
    .toBeGreaterThan(10)

  await expect
    .poll(async () =>
      page.evaluate(() =>
        (
          (window as unknown as { __nortiaSpoken?: string[] })
            .__nortiaSpoken ?? []
        ).some((text) => text.includes('Gira a la derecha en Malecón.')),
      ),
    )
    .toBe(true)

  await page.getByRole('button', { name: 'Ver en 2D' }).click()
  await expect
    .poll(async () => {
      const current = await map()
      return current?.pitch ?? 99
    })
    .toBeLessThan(1)

  await page.getByRole('button', { name: 'Ver en 3D' }).click()
  await expect
    .poll(async () => {
      const current = await map()
      return current?.pitch ?? 0
    })
    .toBeGreaterThan(40)

  await page.mouse.move(300, 450)
  await page.mouse.down()
  await page.mouse.move(420, 450, { steps: 6 })
  await page.mouse.up()

  await expect(page.getByRole('button', { name: 'Seguir' })).toBeVisible()
  await page.getByRole('button', { name: 'Seguir' }).click()
  await expect(page.getByRole('button', { name: 'Seguir' })).toBeHidden()

  await page.getByRole('button', { name: 'Terminar' }).click()
  await expect(page).toHaveURL(/\/map$/)
  expect(
    await page.evaluate(() =>
      sessionStorage.getItem('nortia.navigation.session'),
    ),
  ).toBeNull()
})

test('navegación: el desvío recalcula solo cada 10 s', async ({ page }) => {
  test.setTimeout(120_000)
  const requests: Array<Record<string, unknown>> = []

  await page.route('**/valhalla/route**', async (route) => {
    requests.push(
      JSON.parse(route.request().postData() ?? '{}') as Record<string, unknown>,
    )
    // Dejamos ver la tarjeta de desvío mientras se calcula la ruta nueva.
    // 1.5 s da margen suficiente incluso con la suite en paralelo.
    await new Promise((done) => setTimeout(done, 1_500))
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ trip }),
    })
  })

  await seedNavigation(page, start.lat, start.lng, { fakeGeo: true })

  await setFakeLocation(page, start.lat + 0.011, start.lng + 0.0002)

  await expect(page.getByText('Estás fuera de la ruta')).toBeVisible({
    timeout: 15_000,
  })
  await expect(page.getByText('Estamos calculando una ruta nueva desde tu ubicación.')).toBeVisible()

  await expect
    .poll(() => requests.length, { timeout: 15_000 })
    .toBeGreaterThan(0)
  await expect(page.getByText('Estás fuera de la ruta')).toBeHidden({
    timeout: 10_000,
  })

  const locations = requests[0]?.locations as
    | Array<{ lat: number; lon: number }>
    | undefined
  expect(locations).toHaveLength(2)
  expect(locations?.[0]?.lat).toBeCloseTo(start.lat + 0.011, 3)
})

test('navegación: baja el GPS a 3 s en rectas y vuelve a 1 Hz', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await seedNavigation(page, start.lat, start.lng, { fakeGeo: true })

  const main = page.locator('main')
  await expect(main).toHaveAttribute('data-gps-mode', 'high')

  for (let index = 1; index <= 4; index += 1) {
    await setFakeLocation(
      page,
      start.lat + index * 0.0005,
      start.lng,
    )
    await page.waitForTimeout(150)
  }

  await expect(main).toHaveAttribute('data-gps-mode', 'low', {
    timeout: 10_000,
  })

  await setFakeLocation(page, start.lat + 0.0025, start.lng + 0.001)

  await expect(main).toHaveAttribute('data-gps-mode', 'high', {
    timeout: 10_000,
  })
})
