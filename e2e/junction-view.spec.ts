import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { createConfirmedUser, deleteUser } from './helpers'

const START = { lat: 24.1426, lng: -110.3128 }
const END = { lat: 24.1456, lng: -110.3128 }

/** Codifica una polilínea de Valhalla (precisión 6, orden lat/lng). */
function encodeValue(value: number): string {
  let next = value < 0 ? ~(value << 1) : value << 1
  let output = ''

  while (next >= 0x20) {
    output += String.fromCharCode((0x20 | (next & 0x1f)) + 63)
    next >>= 5
  }

  return output + String.fromCharCode(next + 63)
}

function encodePolyline6(points: Array<{ lat: number; lng: number }>): string {
  let lastLat = 0
  let lastLng = 0
  let output = ''

  for (const point of points) {
    const lat = Math.round(point.lat * 1_000_000)
    const lng = Math.round(point.lng * 1_000_000)
    output += encodeValue(lat - lastLat)
    output += encodeValue(lng - lastLng)
    lastLat = lat
    lastLng = lng
  }

  return output
}

const SHAPE = encodePolyline6(
  Array.from({ length: 31 }, (_, index) => ({
    lat: START.lat + index * 0.0001,
    lng: START.lng,
  })),
)

const trip = {
  locations: [
    { lat: START.lat, lon: START.lng, name: 'Origen' },
    { lat: END.lat, lon: END.lng, name: 'Destino' },
  ],
  legs: [
    {
      shape: SHAPE,
      summary: { length: 0.333, time: 240 },
      maneuvers: [
        {
          type: 10,
          instruction: 'Gira a la derecha en Malecón.',
          verbal_pre_transition_instruction: 'Gira a la derecha en Malecón.',
          time: 240,
          begin_shape_index: 30,
          end_shape_index: 30,
          street_names: ['Malecón'],
        },
      ],
    },
  ],
  summary: { length: 0.333, time: 240 },
}

const session = {
  trip,
  mode: 'walk',
  language: 'es',
  stops: [],
  createdAt: Date.now(),
}

/** Giro a la derecha a 555 m del origen, con carriles como los da Valhalla. */
const TURN_LAT = START.lat + 0.005
const turnTrip = {
  ...trip,
  legs: [
    {
      shape: encodePolyline6([
        ...Array.from({ length: 51 }, (_, index) => ({
          lat: START.lat + index * 0.0001,
          lng: START.lng,
        })),
        ...Array.from({ length: 30 }, (_, index) => ({
          lat: TURN_LAT,
          lng: START.lng + (index + 1) * 0.0001,
        })),
      ]),
      summary: { length: 0.86, time: 300 },
      maneuvers: [
        {
          ...trip.legs[0].maneuvers[0],
          begin_shape_index: 50,
          end_shape_index: 80,
          lanes: [
            { directions: 8 },
            { directions: 2 | 64, valid: 64 },
            { directions: 64, valid: 64, active: 64 },
          ],
        },
        {
          ...trip.legs[0].maneuvers[0],
          type: 4,
          instruction: 'Has llegado.',
          begin_shape_index: 80,
          end_shape_index: 80,
        },
      ],
    },
  ],
}
const turnSession = { ...session, trip: turnTrip }

/** Cuenta los píxeles del azul de la ruta en una captura del elemento. */
async function countRoutePixels(page: Page, png: Buffer): Promise<number> {
  return page.evaluate(async (base64) => {
    const image = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${base64}`)).blob(),
    )
    const canvas = new OffscreenCanvas(image.width, image.height)
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, image.width, image.height)
    let count = 0
    // Se ignora el borde derecho, donde está la barra azul de aproximación.
    for (let index = 0; index < data.length; index += 4) {
      if ((index / 4) % image.width > image.width * 0.85) continue
      const [red, green, blue] = [data[index], data[index + 1], data[index + 2]]
      if (blue > 170 && red < 100 && blue - green > 40) count += 1
    }
    return count
  }, png.toString('base64'))
}

type JunctionSettings = {
  mode: 'split' | 'fullscreen' | 'off'
  layout: 'auto' | 'top_bottom' | 'side_by_side'
  trigger: 'all_maneuvers' | 'complex_only' | 'manual'
  distanceM: number
  duration: 'until_passed' | '3s' | '5s'
}

async function prepare(
  page: Page,
  settings: Partial<JunctionSettings> = {},
  latitude = START.lat,
  options: { session?: typeof session; mapStyle?: 'mercedes' | 'dark' } = {},
) {
  await page.addInitScript(
    ({ junctionSettings, start }) => {
      localStorage.setItem('nortia.locale', 'es')
      localStorage.setItem(
        'nortia.junctionView.settings',
        JSON.stringify(junctionSettings),
      )

      const store = window as unknown as {
        __nortiaSpoken?: string[]
      }
      store.__nortiaSpoken = []

      if ('speechSynthesis' in window) {
        window.speechSynthesis.speak = (utterance) => {
          store.__nortiaSpoken?.push(utterance.text)
        }
        window.speechSynthesis.cancel = () => {}
      }

      let current = { lat: start.lat, lng: start.lng }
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
          heading: 0,
          speed: 5,
        },
        timestamp: Date.now(),
      })

      const fake = {
        watchPosition: (success: (position: GeolocationPosition) => void) => {
          const id = nextId
          nextId += 1
          watchers.set(id, success)
          success(makePosition())
          return id
        },
        clearWatch: (id: number) => watchers.delete(id),
        getCurrentPosition: (success: (position: GeolocationPosition) => void) => {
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
    {
      junctionSettings: {
        mode: 'split',
        layout: 'auto',
        trigger: 'all_maneuvers',
        distanceM: 200,
        duration: 'until_passed',
        ...settings,
      },
      start: { lat: latitude, lng: START.lng },
    },
  )

  await page.addInitScript((value) => {
    sessionStorage.setItem('nortia.navigation.session', JSON.stringify(value))
  }, options.session ?? session)

  if (options.mapStyle) {
    await page.addInitScript((mapStyle) => {
      localStorage.setItem('nortia.map.preferences', JSON.stringify({ mapStyle }))
    }, options.mapStyle)
  }

  await page.route('**/valhalla/trace_attributes**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ edges: [] }),
    })
  })
}

async function move(page: Page, lat: number) {
  await page.evaluate(
    ({ nextLat }) => {
      ;(
        window as unknown as {
          __setFakeGeo?: (lat: number, lng: number) => void
        }
      ).__setFakeGeo?.(nextLat, -110.3128)
    },
    { nextLat: lat },
  )
}

async function openNavigation(page: Page) {
  await page.goto('/navigate')
  await expect(
    page.getByRole('status').getByText('Gira a la derecha en Malecón.'),
  ).toBeVisible({ timeout: 15_000 })
}

const PASSWORD = 'Nortia-local-2026'

async function login(page: Page, email: string) {
  await page.addInitScript(() =>
    localStorage.setItem('nortia.locale', 'es'),
  )
  await page.goto('/login')
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })
}

test('ajustes de vista de maniobra: preview, controles dependientes y persistencia', async ({
  page,
}) => {
  test.setTimeout(150_000)
  const stamp = Date.now()
  const email = `junction-settings-${stamp}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await login(page, email)

    await page.goto('/settings/navigation')
    await expect(page).toHaveURL(/\/settings\/navigation\/view$/)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Vista de maniobra' }),
    ).toBeVisible()

    const preview = page.getByTestId('junction-preview')
    const previewView = preview.getByTestId('junction-view')

    await expect(preview).toHaveAttribute('data-mode', 'split')
    await expect(previewView).toHaveAttribute('data-layout', 'side_by_side')
    await expect(
      page.getByRole('button', { name: 'Guardar ajustes' }),
    ).toBeDisabled()

    await page.getByRole('button', { name: 'Reproducir' }).click()
    await expect(
      page.getByRole('button', { name: 'Pausar' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Pausar' }).click()

    await page.getByRole('radio', { name: /^Arriba\/abajo/ }).click()
    await expect(previewView).toHaveAttribute('data-layout', 'top_bottom')
    await expect(page.getByText('Cambios sin guardar')).toBeVisible()

    const previewMap = preview.getByTestId('junction-preview-map')
    const marker = preview.getByTestId('junction-preview-marker')
    const mapBox = await previewMap.boundingBox()
    const markerBox = await marker.boundingBox()
    expect(mapBox).not.toBeNull()
    expect(markerBox).not.toBeNull()
    expect(markerBox!.x).toBeGreaterThanOrEqual(mapBox!.x)
    expect(markerBox!.y).toBeGreaterThanOrEqual(mapBox!.y)
    expect(markerBox!.x + markerBox!.width).toBeLessThanOrEqual(
      mapBox!.x + mapBox!.width,
    )
    expect(markerBox!.y + markerBox!.height).toBeLessThanOrEqual(
      mapBox!.y + mapBox!.height,
    )

    await page.reload()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Vista de maniobra' }),
    ).toBeVisible()
    await expect(page.getByTestId('junction-view')).toHaveAttribute(
      'data-layout',
      'side_by_side',
    )

    await page.getByRole('radio', { name: /^Pantalla completa/ }).click()
    await expect(preview).toHaveAttribute('data-mode', 'fullscreen')
    await expect(page.getByTestId('junction-view')).toHaveAttribute(
      'data-fullscreen',
      'true',
    )

    const previewBox = await preview.boundingBox()
    const fullscreenViewBox = await previewView.boundingBox()
    expect(previewBox).not.toBeNull()
    expect(fullscreenViewBox).not.toBeNull()
    expect(fullscreenViewBox!.width).toBeGreaterThan(previewBox!.width - 48)
    await expect(
      page.getByRole('radiogroup', { name: 'Posición' }),
    ).toHaveCount(0)
    await expect(
      page.getByText('La pantalla completa no usa la posición dividida.'),
    ).toBeVisible()

    await page.getByRole('radio', { name: /^Solo manual/ }).click()
    await expect(
      page.getByRole('slider', { name: 'Antelación' }),
    ).toHaveCount(0)
    await expect(
      page.getByText(
        'En modo manual no hay antelación: el botón aparece cuando hay una maniobra cerca.',
      ),
    ).toBeVisible()
    await expect(
      page.getByRole('radiogroup', { name: 'Duración' }),
    ).toBeVisible()

    await page.getByRole('radio', { name: /^Desactivada/ }).click()
    await expect(preview).toHaveAttribute('data-mode', 'off')
    await expect(
      page.getByText('La vista está desactivada.'),
    ).toBeVisible()
    await expect(
      page.getByRole('radiogroup', { name: 'Posición' }),
    ).toHaveCount(0)
    await expect(
      page.getByRole('radiogroup', { name: 'Cuándo mostrarla' }),
    ).toHaveCount(0)
    await expect(
      page.getByRole('radiogroup', { name: 'Duración' }),
    ).toHaveCount(0)
    await expect(
      page.getByRole('slider', { name: 'Antelación' }),
    ).toHaveCount(0)

    await page.getByRole('radio', { name: /^Dividida/ }).click()
    await page.getByRole('radio', { name: /^Solo complejas/ }).click()
    await page.getByRole('button', { name: 'Restaurar valores' }).click()
    await expect(
      page.getByText(
        'Valores por defecto listos. Pulsa Guardar para aplicarlos.',
      ),
    ).toBeVisible()
    await expect(
      page.getByRole('radio', { name: /^Dividida/ }),
    ).toHaveAttribute('aria-checked', 'true')
    await expect(
      page.getByRole('radio', { name: /^Automática/ }),
    ).toHaveAttribute('aria-checked', 'true')
    await expect(
      page.getByRole('radio', { name: /^Todas las maniobras/ }),
    ).toHaveAttribute('aria-checked', 'true')
    await expect(
      page.getByRole('slider', { name: 'Antelación' }),
    ).toHaveValue('200')
    await expect(
      page.getByRole('radio', { name: /^Hasta pasar/ }),
    ).toHaveAttribute('aria-checked', 'true')

    await page.getByRole('radio', { name: /^Lado a lado/ }).click()
    await page.getByRole('radio', { name: /^Solo complejas/ }).click()
    await page.locator('input[type="range"]').evaluate((element) => {
      const input = element as HTMLInputElement
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set
      setter?.call(input, '400')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await page.getByRole('radio', { name: /^5 segundos/ }).click()
    await page.getByRole('button', { name: 'Guardar ajustes' }).click()
    await expect(
      page.getByText('Listo. Tus ajustes de navegación quedaron guardados.'),
    ).toBeVisible()

    await page.reload()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Vista de maniobra' }),
    ).toBeVisible()
    await expect(
      page.getByRole('radio', { name: /^Dividida/ }),
    ).toHaveAttribute('aria-checked', 'true')
    await expect(
      page.getByRole('radio', { name: /^Lado a lado/ }),
    ).toHaveAttribute('aria-checked', 'true')
    await expect(
      page.getByRole('radio', { name: /^Solo complejas/ }),
    ).toHaveAttribute('aria-checked', 'true')
    await expect(
      page.getByRole('radio', { name: /^5 segundos/ }),
    ).toHaveAttribute('aria-checked', 'true')
    await expect(
      page.getByRole('slider', { name: 'Antelación' }),
    ).toHaveValue('400')

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.reload()
    await expect(
      page.getByRole('button', { name: 'Reproducir' }),
    ).toHaveCount(0)
    await expect(
      page.getByText(
        'La animación está desactivada por tus preferencias de accesibilidad.',
      ),
    ).toBeVisible()
  } finally {
    if (userId) await deleteUser(userId)
  }
})

test('vista de maniobra: split automático en móvil queda arriba/abajo', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 390, height: 844 })
  await prepare(page, {}, START.lat + 0.0014)
  await openNavigation(page)

  const junction = page.getByTestId('junction-view')
  await expect(junction).toBeVisible({ timeout: 10_000 })
  await expect(page.locator('main')).toHaveAttribute(
    'data-junction-layout',
    'top_bottom',
  )
  await expect(
    page.getByRole('button', { name: 'Ver a pantalla completa' }),
  ).toBeVisible()

  const mapBox = await page.getByTestId('navigation-map-area').boundingBox()
  const junctionBox = await junction.boundingBox()
  const frameBox = await page.getByTestId('junction-scene-frame').boundingBox()
  expect(mapBox).not.toBeNull()
  expect(junctionBox).not.toBeNull()
  expect(frameBox).not.toBeNull()
  // El mapa ocupa toda el área disponible y la vista de maniobra flota abajo.
  expect(mapBox!.height).toBeGreaterThan(650)
  expect(junctionBox!.y).toBeGreaterThan(mapBox!.y + mapBox!.height / 2)
  expect(junctionBox!.y + junctionBox!.height).toBeLessThanOrEqual(
    mapBox!.y + mapBox!.height + 2,
  )
  expect(frameBox!.height).toBeGreaterThan(200)

  await page.getByRole('button', { name: 'Ver a pantalla completa' }).click()
  await expect(page.locator('main')).toHaveAttribute(
    'data-junction-layout',
    'fullscreen',
  )
  await expect(
    page.getByRole('button', { name: 'Vista dividida' }),
  ).toBeVisible()
  const fullscreenFrame = await page
    .getByTestId('junction-scene-frame')
    .boundingBox()
  const fullscreenMap = await page
    .getByTestId('navigation-map-area')
    .boundingBox()
  expect(fullscreenFrame).not.toBeNull()
  expect(fullscreenMap).not.toBeNull()
  expect(fullscreenFrame!.height).toBeGreaterThan(
    fullscreenMap!.height * 0.9,
  )
})

test('vista de maniobra: split automático en móvil horizontal usa lado a lado', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 844, height: 390 })
  await prepare(page, {}, START.lat + 0.0014)
  await openNavigation(page)

  const junction = page.getByTestId('junction-view')
  await expect(junction).toBeVisible({ timeout: 10_000 })
  await expect(page.locator('main')).toHaveAttribute(
    'data-junction-layout',
    'side_by_side',
  )

  const mapBox = await page.getByTestId('navigation-map-area').boundingBox()
  const junctionBox = await junction.boundingBox()
  const frameBox = await page.getByTestId('junction-scene-frame').boundingBox()
  const footerBox = await page.locator('footer').boundingBox()
  const endBox = await page
    .getByRole('button', { name: 'Terminar' })
    .boundingBox()
  expect(mapBox).not.toBeNull()
  expect(junctionBox).not.toBeNull()
  expect(frameBox).not.toBeNull()
  expect(footerBox).not.toBeNull()
  expect(endBox).not.toBeNull()
  expect(mapBox!.width).toBeGreaterThan(800)
  expect(junctionBox!.x).toBeGreaterThan(844 / 2)
  expect(junctionBox!.y).toBeGreaterThanOrEqual(mapBox!.y - 2)
  expect(junctionBox!.y + junctionBox!.height).toBeLessThanOrEqual(
    footerBox!.y + 2,
  )
  expect(frameBox!.height).toBeGreaterThan(220)
  expect(endBox!.x + endBox!.width).toBeLessThanOrEqual(844)
  expect(footerBox!.y + footerBox!.height).toBeLessThanOrEqual(391)
  expect(footerBox!.height).toBeLessThan(95)
})

test('vista de maniobra: pantalla completa conserva instrucción y hace peek', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await prepare(page, { mode: 'fullscreen' }, START.lat + 0.0014)
  await openNavigation(page)

  const junction = page.getByTestId('junction-view')
  await expect(junction).toBeVisible({ timeout: 10_000 })
  await expect(page.locator('main')).toHaveAttribute(
    'data-junction-layout',
    'fullscreen',
  )
  await expect(
    page.getByRole('status').getByText('Gira a la derecha en Malecón.'),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Ver mapa' }).click()
  // El botón vive dentro de la vista: comprobarlo aparte dependía de llegar
  // antes de que acabaran los 3 s del vistazo.
  await expect(junction).toBeHidden()

  // Vuelve a los 3 s; el margen cubre los bloqueos del WebGL por CPU.
  await expect(junction).toBeVisible({ timeout: 15_000 })
})

test('vista de maniobra: captura el mapa real y la barra se reduce al acercarse', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await prepare(page, { distanceM: 200 }, START.lat + 0.0014)
  await openNavigation(page)

  const junction = page.getByTestId('junction-view')
  await expect(junction).toBeVisible({ timeout: 10_000 })
  const scene = page.getByTestId('junction-scene-frame')
  await expect(scene).toHaveAttribute('data-renderer', 'map', {
    timeout: 25_000,
  })

  const fill = page.getByTestId('junction-progress-fill')
  await expect(fill).toHaveAttribute('data-progress', '1.000')
  const before = Number(await fill.getAttribute('data-progress'))
  const marker = page.getByTestId('maneuver-vehicle-marker')
  const markerBefore = await marker.getAttribute('data-vehicle-distance')
  expect(markerBefore).toBeTruthy()
  await expect(marker).toHaveAttribute('data-marker-preset', 'arrow_red')
  await expect(marker.getByTestId('user-marker').locator('img')).toBeVisible()
  await expect(
    junction.getByTestId('maneuver-route-cue').first(),
  ).toBeVisible()
  await expect(junction.getByTestId('maneuver-destination-arrow')).toBeVisible()

  await move(page, START.lat + 0.0018)

  await expect
    .poll(async () => Number(await fill.getAttribute('data-progress')), {
      timeout: 10_000,
    })
    .toBeLessThan(before)
  await expect
    .poll(async () => marker.getAttribute('data-vehicle-distance'), { timeout: 10_000 })
    .not.toBe(markerBefore)
  await expect(scene).toHaveAttribute('data-renderer', 'map')
})

test('vista de maniobra: off no muestra nada', async ({ page }) => {
  test.setTimeout(120_000)
  await prepare(page, { mode: 'off' })
  await openNavigation(page)
  await move(page, START.lat + 0.0014)

  await page.waitForTimeout(900)
  await expect(page.getByTestId('junction-view')).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Ver a pantalla completa' }),
  ).toHaveCount(0)
})

test('vista de maniobra: la distancia de 200 m se respeta', async ({ page }) => {
  test.setTimeout(120_000)
  await prepare(page, { distanceM: 200 })
  await openNavigation(page)

  await page.waitForTimeout(900)
  await expect(page.getByTestId('junction-view')).toHaveCount(0)

  await move(page, START.lat + 0.0014)
  await expect(page.getByTestId('junction-view')).toBeVisible({
    timeout: 10_000,
  })
})

test('vista de maniobra: manual no se abre sola y el botón funciona', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await prepare(page, { trigger: 'manual' }, START.lat + 0.0014)
  await openNavigation(page)

  await page.waitForTimeout(900)
  await expect(page.getByTestId('junction-view')).toHaveCount(0)
  const open = page.getByRole('button', { name: 'Ver vista de cruce' })
  await expect(open).toBeVisible({ timeout: 10_000 })

  await open.click()
  await expect(page.getByTestId('junction-view')).toBeVisible()
})

test('vista de maniobra: la ruta azul se ve en un tramo completamente recto', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await prepare(page, {}, START.lat + 0.0014)
  await openNavigation(page)

  const scene = page.getByTestId('junction-scene-frame')
  await expect(scene).toHaveAttribute('data-renderer', 'map', {
    timeout: 25_000,
  })
  expect(await countRoutePixels(page, await scene.screenshot())).toBeGreaterThan(
    400,
  )
})

test('vista de maniobra: muestra carriles y se acerca al cruce por etapas', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await prepare(page, { distanceM: 400 }, TURN_LAT - 0.0034, {
    session: turnSession,
  })
  await openNavigation(page)

  const scene = page.getByTestId('junction-scene-frame')
  await expect(scene).toHaveAttribute('data-stage', 'far', { timeout: 15_000 })
  await expect(scene).toHaveAttribute('data-renderer', 'map', {
    timeout: 25_000,
  })

  const lanes = page.getByTestId('junction-lanes').getByRole('listitem')
  await expect(lanes).toHaveCount(3)
  await expect(lanes.nth(0)).toHaveAttribute('data-lane-state', 'invalid')
  await expect(lanes.nth(2)).toHaveAttribute('data-lane-state', 'recommended')
  await expect(lanes.nth(2)).toHaveAccessibleName('Carril 3 de 3: Recomendado')

  const sceneUrl = () =>
    scene.locator('img[src^="blob:"]').last().getAttribute('src')
  const farUrl = await sceneUrl()

  await move(page, TURN_LAT - 0.0018)
  await expect(scene).toHaveAttribute('data-stage', 'mid')
  // Nunca vuelve al indicador de carga entre etapas.
  await expect(scene).toHaveAttribute('data-renderer', 'map', { timeout: 250 })
  await expect.poll(sceneUrl, { timeout: 25_000 }).not.toBe(farUrl)
  const midUrl = await sceneUrl()

  await move(page, TURN_LAT - 0.0006)
  await expect(scene).toHaveAttribute('data-stage', 'near')
  await expect.poll(sceneUrl, { timeout: 25_000 }).not.toBe(midUrl)

  // Un salto del GPS hacia atrás no aleja la escena.
  await move(page, TURN_LAT - 0.0009)
  await expect(scene).toHaveAttribute('data-stage', 'near')
})

test('vista de maniobra: usa la escena oscura con el estilo Noche', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await prepare(page, {}, TURN_LAT - 0.0015, {
    session: turnSession,
    mapStyle: 'dark',
  })
  await openNavigation(page)

  const scene = page.getByTestId('junction-scene-frame')
  await expect(scene).toHaveAttribute('data-night', 'true', { timeout: 15_000 })
  await expect(scene).toHaveAttribute('data-renderer', 'map', {
    timeout: 25_000,
  })
})
