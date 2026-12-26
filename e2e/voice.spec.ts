import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { createConfirmedUser, deleteUser } from './helpers'

const PASSWORD = 'Nortia-local-2026'
const START = { lat: 24.1426, lng: -110.3128 }
const END = { lat: 24.1456, lng: -110.3128 }

type Spoken = {
  text: string
  lang: string
  volume: number
  rate: number
}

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

async function browserVoice(page: Page) {
  await page.addInitScript(() => {
    try {
      Object.defineProperty(navigator, 'storage', {
        configurable: true,
        value: {},
      })
    } catch {
      // Si no se puede simular, el test igualmente usa el proveedor real.
    }

    const store = window as unknown as { __nortiaSpoken?: Spoken[] }
    store.__nortiaSpoken = []

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel = () => {}
      window.speechSynthesis.speak = (utterance) => {
        store.__nortiaSpoken?.push({
          text: utterance.text,
          lang: utterance.lang,
          volume: utterance.volume,
          rate: utterance.rate,
        })
        setTimeout(() => utterance.onend?.(new Event('end')), 0)
      }
    }
  })
}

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

async function setNativeRange(page: Page, index: number, value: string) {
  await page.locator('input[type="range"]').nth(index).evaluate((element, next) => {
    const input = element as HTMLInputElement
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set
    setter?.call(input, next)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }, value)
}

test('voz: el panel prueba la voz elegida con volumen y velocidad', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const email = `voice-panel-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await browserVoice(page)
    await login(page, email)
    await page.goto('/settings/voice')
    await expect(
      page.getByRole('heading', { name: 'Ajustes · Voz' }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Guardar ajustes' }),
    ).toBeEnabled()

    await expect(
      page.getByText(/Este navegador usará la voz del sistema/),
    ).toBeVisible()

    await page.getByRole('radio', { name: /Español \(España\)/ }).click()
    await setNativeRange(page, 0, '0.5')
    await setNativeRange(page, 1, '1.2')

    await page.getByRole('button', { name: 'Probar voz' }).click()

    await expect
      .poll(async () =>
        page.evaluate(() => {
          const spoken =
            (window as unknown as { __nortiaSpoken?: Spoken[] })
              .__nortiaSpoken ?? []
          const last = spoken.at(-1)
          return Boolean(
            last &&
              last.lang === 'es-ES' &&
              Math.abs(last.volume - 0.5) < 0.01 &&
              Math.abs(last.rate - 1.2) < 0.01 &&
              last.text.includes('En 300 metros'),
          )
        }),
      )
      .toBe(true)

    await page.getByRole('button', { name: 'Guardar ajustes' }).click()
    await expect(
      page.getByText('Listo. Tus ajustes de voz quedaron guardados.'),
    ).toBeVisible()

    await page.reload()
    await expect(
      page.getByRole('button', { name: 'Guardar ajustes' }),
    ).toBeEnabled()
    await expect(
      page.getByRole('radio', { name: /Español \(España\)/ }),
    ).toHaveAttribute('aria-checked', 'true')
    await expect(page.locator('input[type="range"]').nth(0)).toHaveValue('0.5')
    await expect(page.locator('input[type="range"]').nth(1)).toHaveValue('1.2')
  } finally {
    if (userId) await deleteUser(userId)
  }
})

test('voz: avisa según la velocidad durante la navegación', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await browserVoice(page)

  await page.addInitScript(
    ({ session, START }) => {
      localStorage.setItem('nortia.locale', 'es')
      sessionStorage.setItem('nortia.navigation.session', JSON.stringify(session))

      let current = { lat: START.lat, lng: START.lng }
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
    { session, START },
  )

  await page.route('**/valhalla/trace_attributes**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ edges: [] }),
    })
  })

  await page.goto('/navigate')
  await expect(
    page.getByRole('status').getByText('Gira a la derecha en Malecón.'),
  ).toBeVisible({ timeout: 15_000 })

  const spoken = async () =>
    page.evaluate(
      () =>
        (
          window as unknown as { __nortiaSpoken?: Spoken[] }
        ).__nortiaSpoken ?? [],
    )

  await page.evaluate(() => {
    ;(
      window as unknown as {
        __setFakeGeo?: (lat: number, lng: number) => void
      }
    ).__setFakeGeo?.(24.1448, -110.3128)
  })
  // A 5 m/s el aviso previo toca a 100 m (20 s) y “Ahora” a 20 m (4 s).
  await expect
    .poll(async () =>
      (await spoken()).some((item) => item.text.includes('En 90 metros')),
    )
    .toBe(true)

  await page.evaluate(() => {
    ;(
      window as unknown as {
        __setFakeGeo?: (lat: number, lng: number) => void
      }
    ).__setFakeGeo?.(24.14545, -110.3128)
  })
  await expect
    .poll(async () =>
      (await spoken()).some((item) => item.text.startsWith('Ahora,')),
    )
    .toBe(true)
})
