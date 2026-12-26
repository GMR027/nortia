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
  options: {
    fakeGeo?: boolean
    mode?: 'walk' | 'car' | 'truck'
    trip?: unknown
    speed?: number
  } = {},
) {
  await prepare(page)
  await page.addInitScript(
    (value) => {
      sessionStorage.setItem(
        'nortia.navigation.session',
        JSON.stringify(value),
      )
    },
    {
      ...navigationSession,
      mode: options.mode ?? 'walk',
      ...(options.trip ? { trip: options.trip } : {}),
    },
  )

  if (options.fakeGeo) {
    await page.addInitScript(
      ({ initialLat, initialLng, speed }) => {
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
            speed,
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
      { initialLat: lat, initialLng: lng, speed: options.speed ?? 0 },
    )
  } else {
    await page.context().grantPermissions(['geolocation'])
    await setLocation(page, lat, lng)
  }

  await page.goto('/navigate')
  await expect(
    page.getByRole('status').getByText('Gira a la derecha en Malecón.'),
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

test('planificador: inicia desde el pie y permite cancelar la ruta al cerrar', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await prepare(page)
  await mockPlanner(page)
  await page.context().grantPermissions(['geolocation'])
  await setLocation(page, start.lat, start.lng)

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
  await expect(
    dialog.getByRole('button', { name: 'Iniciar navegación' }),
  ).toBeEnabled()

  await page.getByRole('button', { name: 'Cerrar planificador' }).click()
  await expect(
    page.getByRole('button', { name: 'Cancelar ruta' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Iniciar navegación' }),
  ).toBeVisible()

  const routeCount = () =>
    page.evaluate(() => {
      const map = (
        window as unknown as {
          __nortiaMap?: {
            querySourceFeatures: (source: string) => unknown[]
          }
        }
      ).__nortiaMap
      return map ? map.querySourceFeatures('route').length : -1
    })
  await expect.poll(routeCount).toBeGreaterThan(0)

  await page.getByRole('button', { name: 'Cancelar ruta' }).click()
  await expect(
    page.getByRole('button', { name: 'Cancelar ruta' }),
  ).toHaveCount(0)
  await expect.poll(routeCount).toBe(0)
})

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
    page.getByRole('status').getByText('Gira a la derecha en Malecón.'),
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

test('navegación: aplica el mapa 3D inmersivo si está activado en un equipo compatible', async ({
  page,
}) => {
  test.setTimeout(180_000)
  await seedNavigation(page, start.lat, start.lng)

  await page.addInitScript(() => {
    localStorage.setItem('nortia.performance.mode', 'detailed')
    localStorage.setItem(
      'nortia.settings.preferences',
      JSON.stringify({ performanceMode: 'detailed' }),
    )
    localStorage.setItem(
      'nortia.map.preferences',
      JSON.stringify({
        mapStyle: 'dark',
        hillshade: false,
        is3D: true,
        immersive3D: true,
        activeLayers: [],
        markerSize: 1,
      }),
    )
  })
  await page.reload()

  await expect(page.getByTestId('navigation-map')).toHaveAttribute(
    'data-immersive-3d',
    'true',
  )
  await expect(page.getByTestId('user-marker')).toHaveAttribute(
    'data-immersive',
    'true',
  )

  await expect
    .poll(async () =>
      page.evaluate(() => {
        const map = (
          window as unknown as {
            __nortiaNavigationMap?: {
              getPitch: () => number
              getPaintProperty: (id: string, property: string) => unknown
            }
          }
        ).__nortiaNavigationMap
        if (!map) return null
        return {
          pitch: Math.round(map.getPitch()),
          casingWidth: map.getPaintProperty('route-casing', 'line-width'),
        }
      }),
    )
    .toEqual({ pitch: 58, casingWidth: 20 })

  await page.getByRole('button', { name: 'Ver en 2D' }).click()
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const map = (
          window as unknown as {
            __nortiaNavigationMap?: { getPitch: () => number }
          }
        ).__nortiaNavigationMap
        return map ? Math.round(map.getPitch()) : 99
      }),
    )
    .toBe(0)
})

test('navegación: corredor vial con carriles y vehículo 3D en auto', async ({
  page,
}) => {
  test.setTimeout(180_000)
  await seedNavigation(page, start.lat, start.lng, { mode: 'car' })

  await page.addInitScript(() => {
    localStorage.setItem('nortia.performance.mode', 'detailed')
    localStorage.setItem(
      'nortia.settings.preferences',
      JSON.stringify({ performanceMode: 'detailed' }),
    )
    localStorage.setItem(
      'nortia.map.preferences',
      JSON.stringify({
        mapStyle: 'dark',
        hillshade: false,
        is3D: true,
        immersive3D: true,
        activeLayers: [],
        markerSize: 1,
      }),
    )
  })
  // Overpass simulado: devuelve semáforos sobre la ruta para probar la capa 3D.
  await page.route('**/api/interpreter', async (route) => {
    const elements = Array.from({ length: 12 }, (_, index) => ({
      type: 'node',
      id: 100 + index,
      lat: start.lat + index * 0.0004,
      lon: start.lng,
    }))
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ elements }),
    })
  })
  await page.reload()

  await expect(page.getByTestId('navigation-map')).toHaveAttribute(
    'data-corridor-3d',
    'true',
  )
  await expect(page.getByTestId('user-marker')).toHaveCount(1)
  await expect(page.getByTestId('navigation-destination')).toHaveCount(1)
  await expect
    .poll(async () =>
      Number(
        await page
          .getByTestId('navigation-map')
          .getAttribute('data-traffic-signals'),
      ),
      { timeout: 15_000 },
    )
    .toBeGreaterThan(0)

  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const map = (
            window as unknown as {
              __nortiaNavigationMap?: {
                getLayer: (id: string) => { type?: string } | undefined
                getLayoutProperty: (id: string, property: string) => unknown
                getPaintProperty: (id: string, property: string) => unknown
                getTerrain: () => unknown
                hasImage: (id: string) => boolean
              }
            }
          ).__nortiaNavigationMap
          if (!map) return null
          return {
            flow: Boolean(map.getLayer('route-flow-layer')),
            signals: Boolean(map.getLayer('nortia-route-traffic-signals-layer')),
            corridorDeck: Boolean(map.getLayer('nortia-route-corridor-deck-layer')),
            trees: Boolean(map.getLayer('nortia-route-corridor-trees-layer')),
            signalImage: map.hasImage('nortia-traffic-signal-3d'),
            routeWidth: map.getPaintProperty('route', 'line-width'),
            casingWidth: map.getPaintProperty('route-casing', 'line-width'),
            terrainFlat: map.getTerrain() === null,
          }
        }),
      { timeout: 20_000 },
    )
    .toEqual({
      flow: true,
      signals: true,
      corridorDeck: false,
      trees: false,
      signalImage: true,
      routeWidth: 14,
      casingWidth: 20,
      terrainFlat: true,
    })

  await page.waitForTimeout(500)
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

test('navegación: llegada con bandera, parking persistente y regreso a pie o en auto', async ({
  page,
}) => {
  test.setTimeout(180_000)
  await mockPlanner(page)
  await seedNavigation(page, start.lat, start.lng, { fakeGeo: true })
  await expect(page.getByTestId('navigation-destination')).toHaveCount(1)
  await expect(page.getByTestId('navigation-finish-flag')).toHaveCount(0)

  await setFakeLocation(page, end.lat, end.lng)

  const arrivalCard = page.getByTestId('arrival-card')
  await expect(arrivalCard).toBeVisible({ timeout: 10_000 })
  await expect(arrivalCard.getByText('Ruta terminada')).toBeVisible()
  await expect(page.getByTestId('navigation-finish-flag')).toHaveCount(1)
  await expect(page.getByTestId('navigation-destination')).toHaveCount(0)
  await expect(page.getByTestId('navigation-map')).toHaveAttribute(
    'data-arrived',
    'true',
  )
  await expect(page.getByTestId('navigation-distance')).toHaveText(
    'Ruta terminada',
  )

  const readParking = () =>
    page.evaluate(() => {
      const raw = localStorage.getItem('nortia.parking.point')
      return raw
        ? (JSON.parse(raw) as {
            latitude: number
            longitude: number
            createdAt: number
          })
        : null
    })

  await arrivalCard
    .getByRole('button', { name: 'Marcar como punto de parking' })
    .click()
  await expect(arrivalCard.getByTestId('parking-feedback')).toContainText(
    'Punto de parking guardado',
  )
  const saved = await readParking()
  expect(saved?.latitude).toBeCloseTo(end.lat, 4)
  expect(saved?.longitude).toBeCloseTo(end.lng, 4)
  expect(saved?.createdAt).toBeGreaterThan(0)

  await arrivalCard
    .getByTestId('parking-feedback')
    .getByRole('button', { name: 'Deshacer' })
    .click()
  await expect(arrivalCard.getByTestId('parking-feedback')).toHaveCount(0)
  expect(await readParking()).toBeNull()

  await arrivalCard
    .getByRole('button', { name: 'Marcar como punto de parking' })
    .click()
  await expect(arrivalCard.getByTestId('parking-feedback')).toContainText(
    'Punto de parking guardado',
  )

  await page.getByRole('button', { name: 'Terminar' }).click()
  await expect(page).toHaveURL(/\/map$/)
  await expect(page.getByTestId('parking-card')).toBeVisible()
  await expect(page.getByTestId('parking-marker')).toHaveCount(1)
  await expect(page.getByTestId('parking-distance')).toContainText(
    'Tu auto está a',
  )

  await page.reload()
  await expect(page.getByTestId('parking-card')).toBeVisible()
  await expect(page.getByTestId('parking-marker')).toHaveCount(1)
  expect((await readParking())?.latitude).toBeCloseTo(end.lat, 4)

  await page.getByRole('button', { name: 'Centrar en mi auto' }).click()
  await expect
    .poll(async () =>
      page.evaluate(
        ({ lat, lng }) => {
          const map = (
            window as unknown as {
              __nortiaMap?: {
                getCenter: () => { lat: number; lng: number }
              }
            }
          ).__nortiaMap
          if (!map) return 999
          const center = map.getCenter()
          return Math.max(
            Math.abs(center.lat - lat),
            Math.abs(center.lng - lng),
          )
        },
        { lat: end.lat, lng: end.lng },
      ),
    )
    .toBeLessThan(0.001)

  await page.getByRole('button', { name: 'A pie' }).click()
  const walkPlanner = page.getByRole('dialog', { name: 'Planifica tu ruta' })
  await expect(walkPlanner).toBeVisible()
  await expect(
    walkPlanner.getByRole('button', { name: 'Caminar' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(
    walkPlanner.getByRole('combobox', { name: 'Buscar Destino' }),
  ).toHaveValue('Punto de parking')
  await expect(
    walkPlanner.getByRole('combobox', { name: 'Buscar Origen' }),
  ).toHaveValue('Mi ubicación')
  await walkPlanner.getByRole('button', { name: 'Cerrar planificador' }).click()
  await expect(
    page.getByRole('button', { name: 'Cancelar ruta' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Cancelar ruta' }).click()
  await expect(page.getByTestId('parking-card')).toBeVisible()

  await page
    .getByTestId('parking-card')
    .getByRole('button', { name: 'En auto' })
    .click()
  const carPlanner = page.getByRole('dialog', { name: 'Planifica tu ruta' })
  await expect(carPlanner).toBeVisible()
  await expect(
    carPlanner.getByRole('button', { name: 'Auto' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await carPlanner.getByRole('button', { name: 'Cerrar planificador' }).click()
  await expect(
    page.getByRole('button', { name: 'Cancelar ruta' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Cancelar ruta' }).click()

  const card = page.getByTestId('parking-card')
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: 'Quitar', exact: true }).click()
  const confirm = page.getByRole('dialog', {
    name: '¿Quitar el punto de parking?',
  })
  await expect(confirm).toBeVisible()
  await confirm.getByRole('button', { name: 'Quitar punto' }).click()
  await expect(page.getByTestId('parking-card')).toHaveCount(0)
  await expect(page.getByTestId('parking-marker')).toHaveCount(0)
  expect(await readParking()).toBeNull()

  await page.reload()
  await expect(page.getByTestId('parking-card')).toHaveCount(0)
  await expect(page.getByTestId('parking-marker')).toHaveCount(0)
})

test('navegación: llegar al punto de parking permite quitarlo y deshacer', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await page.addInitScript(
    ({ latitude, longitude }) => {
      localStorage.setItem(
        'nortia.parking.point',
        JSON.stringify({
          latitude,
          longitude,
          accuracy: 5,
          createdAt: Date.now(),
        }),
      )
    },
    { latitude: end.lat, longitude: end.lng },
  )
  await seedNavigation(page, start.lat, start.lng, { fakeGeo: true })

  await setFakeLocation(page, end.lat, end.lng)
  const arrivalCard = page.getByTestId('arrival-card')
  await expect(arrivalCard).toBeVisible({ timeout: 10_000 })
  await expect(arrivalCard.getByText('Ruta terminada')).toBeVisible()
  await expect(arrivalCard.getByText('Has llegado a tu auto')).toBeVisible()
  await expect(
    arrivalCard.getByRole('button', { name: 'Quitar punto de parking' }),
  ).toBeVisible()
  await expect(
    arrivalCard.getByRole('button', { name: 'Marcar como punto de parking' }),
  ).toHaveCount(0)

  await arrivalCard
    .getByRole('button', { name: 'Quitar punto de parking' })
    .click()
  const feedback = arrivalCard.getByTestId('parking-feedback')
  await expect(feedback).toContainText('Punto de parking eliminado')
  expect(
    await page.evaluate(() => localStorage.getItem('nortia.parking.point')),
  ).toBeNull()
  await expect(arrivalCard.getByText('Has llegado a tu auto')).toHaveCount(0)

  await feedback.getByRole('button', { name: 'Deshacer' }).click()
  await expect(arrivalCard.getByTestId('parking-feedback')).toHaveCount(0)
  await expect(arrivalCard.getByText('Has llegado a tu auto')).toBeVisible()
  await expect(
    arrivalCard.getByRole('button', { name: 'Quitar punto de parking' }),
  ).toBeVisible()
  expect(
    await page.evaluate(() => localStorage.getItem('nortia.parking.point')),
  ).not.toBeNull()
})

const chainedTrip = {
  ...trip,
  legs: trip.legs.map((leg) => ({
    ...leg,
    maneuvers: leg.maneuvers.map((maneuver) =>
      maneuver.type === 10 ? { ...maneuver, verbal_multi_cue: true } : maneuver,
    ),
  })),
}

/** Límite de 60 km/h en la primera calle; el resto no tiene dato. */
async function mockSpeedLimits(page: Page) {
  await page.route('**/valhalla/trace_attributes**', (route) =>
    route.fulfill({
      json: {
        edges: [
          { begin_shape_index: 0, end_shape_index: 4, speed_limit: 60 },
          { begin_shape_index: 4, end_shape_index: 35 },
        ],
      },
    }),
  )
}

test('navegación: muestra la maniobra encadenada y el límite de velocidad', async ({
  page,
}) => {
  await mockSpeedLimits(page)
  await seedNavigation(page, start.lat, start.lng, {
    fakeGeo: true,
    mode: 'car',
    trip: chainedTrip,
    speed: 25,
  })

  await expect(page.getByTestId('then-maneuver').first()).toContainText('Luego')
  const indicator = page.getByTestId('speed-indicator')
  await expect(indicator).toHaveAccessibleName(
    'Vas a 90 km/h. Límite de 60 km/h. Superas el límite',
  )
  await expect(indicator).toHaveAttribute('data-over', 'true')

  // Más adelante la vía no tiene límite conocido: solo queda la velocidad.
  await setFakeLocation(page, 24.15, -110.3105)
  await expect(page.getByTestId('speed-limit')).toHaveCount(0)
  await expect(indicator).toHaveAttribute('data-over', 'false')
})

test('navegación: a pie no hay velocímetro ni maniobra encadenada sin dato', async ({
  page,
}) => {
  await mockSpeedLimits(page)
  await seedNavigation(page, start.lat, start.lng, { fakeGeo: true, speed: 1.4 })

  await expect(page.getByTestId('then-maneuver')).toHaveCount(0)
  await expect(page.getByTestId('speed-indicator')).toHaveCount(0)
})

test('navegación: si falla la vista de maniobra, la guía continúa', async ({
  page,
}) => {
  const reports: Array<Record<string, string>> = []
  await page.route('**/rest/v1/rpc/report_client_error', async (route) => {
    reports.push(route.request().postDataJSON())
    await route.fulfill({ status: 204, body: '' })
  })
  await page.route('**/navigation/ManeuverProgressBar.tsx*', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `export function ManeuverProgressBar() {
        throw new Error('fallo de prueba en 24.142612 para ana@correo.com')
      }`,
    }),
  )
  await page.addInitScript(() => {
    localStorage.setItem(
      'nortia.junctionView.settings',
      JSON.stringify({
        mode: 'split',
        layout: 'auto',
        trigger: 'all_maneuvers',
        distanceM: 1000,
        duration: 'until_passed',
      }),
    )
  })
  await seedNavigation(page, start.lat, start.lng, { fakeGeo: true, mode: 'car' })

  await expect.poll(() => reports.length).toBeGreaterThan(0)
  expect(reports[0]).toMatchObject({ p_app: 'web', p_screen: '/navigate' })
  expect(reports[0].p_message).toContain('fallo de prueba')
  expect(JSON.stringify(reports)).not.toMatch(/24\.142612|ana@correo/)

  await expect(page.getByTestId('error-screen')).toHaveCount(0)
  await expect(page.getByTestId('junction-view')).toHaveCount(0)
  await expect(
    page.getByRole('status').getByText('Gira a la derecha en Malecón.'),
  ).toBeVisible()
  await expect(page.getByTestId('navigation-distance')).toBeVisible()
})
