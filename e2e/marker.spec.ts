import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { createConfirmedUser, deleteUser } from './helpers'

const PASSWORD = 'Nortia-local-2026'
const START = { lat: 24.1426, lng: -110.3128 }
const END = { lat: 24.1456, lng: -110.3128 }
const TRANSPARENT_MARKER = resolve(
  process.cwd(),
  'e2e/assets/marker-transparent-64.png',
)
const OPAQUE_MARKER = resolve(
  process.cwd(),
  'e2e/assets/marker-opaque-64.png',
)
const SMALL_MARKER = resolve(process.cwd(), 'e2e/assets/marker-small-32.png')
const LARGE_MARKER = resolve(
  process.cwd(),
  'e2e/assets/marker-large-1025.png',
)
const JPEG_MARKER = resolve(process.cwd(), 'e2e/assets/place-photo-1.jpg')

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
          type: 4,
          instruction: 'Has llegado a tu destino.',
          time: 0,
          begin_shape_index: 30,
          end_shape_index: 30,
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

async function openMarkerSettings(page: Page) {
  await page.goto('/settings/marker')
  await expect(page).toHaveURL(/\/settings\/navigation\/marker$/)
  await expect(
    page.getByRole('heading', { name: 'Marcador' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Guardar marcador' }),
  ).toBeEnabled()
}

test('marcador: rota con el rumbo y respeta la transición de 200 ms', async ({
  page,
}) => {
  test.setTimeout(120_000)

  await page.addInitScript(
    ({ session, START }) => {
      localStorage.setItem('nortia.locale', 'es')
      sessionStorage.setItem('nortia.navigation.session', JSON.stringify(session))

      const current = { lat: START.lat, lng: START.lng }
      const makePosition = (): GeolocationPosition => ({
        coords: {
          latitude: current.lat,
          longitude: current.lng,
          accuracy: 8,
          altitude: null,
          altitudeAccuracy: null,
          heading: 180,
          speed: 5,
        },
        timestamp: Date.now(),
      })
      const fake = {
        watchPosition: (success: (position: GeolocationPosition) => void) => {
          success(makePosition())
          return 1
        },
        clearWatch: () => {},
        getCurrentPosition: (success: (position: GeolocationPosition) => void) => {
          success(makePosition())
        },
      }

      Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: fake,
      })

      // El marcador gira y vuelve a 0 cuando la cámara se orienta: guardamos
      // el giro máximo para no depender de mirar justo en ese instante.
      const seen = window as typeof window & { maxMarkerRotation?: number }
      seen.maxMarkerRotation = 0
      new MutationObserver(() => {
        const value = document
          .querySelector('[data-testid="user-marker"]')
          ?.getAttribute('data-rotation')
        seen.maxMarkerRotation = Math.max(
          seen.maxMarkerRotation ?? 0,
          Math.abs(Number(value ?? 0)),
        )
      }).observe(document, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['data-rotation'],
      })

      if ('speechSynthesis' in window) {
        window.speechSynthesis.speak = () => {}
        window.speechSynthesis.cancel = () => {}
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
  const marker = page.getByTestId('user-marker')
  await expect(marker).toBeVisible({ timeout: 15_000 })
  await expect(marker).toHaveAttribute('data-preset', 'arrow_red')

  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as typeof window & { maxMarkerRotation?: number })
            .maxMarkerRotation ?? 0,
      ),
    )
    .toBeGreaterThan(170)

  const duration = await page
    .getByTestId('user-marker-rotation')
    .evaluate((element) => getComputedStyle(element).transitionDuration)
  expect(duration).toContain('0.2s')
})

test('marcador: el cambio de preset se ve al instante y persiste', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const email = `marker-preset-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await login(page, email)
    await openMarkerSettings(page)

    const preview = page
      .getByTestId('marker-preview')
      .getByTestId('user-marker')
    await expect(preview).toHaveAttribute('data-preset', 'arrow_red')

    await page.getByRole('radio', { name: /Auto/ }).click()
    await expect(preview).toHaveAttribute('data-preset', 'car_top')

    await page.getByRole('button', { name: 'Guardar marcador' }).click()
    await expect(
      page.getByText('Listo. Tu marcador quedó guardado.'),
    ).toBeVisible()

    await page.reload()
    await openMarkerSettings(page)
    await expect(
      page.getByRole('radio', { name: /Auto/ }),
    ).toHaveAttribute('aria-checked', 'true')
    await expect(
      page
        .getByTestId('marker-preview')
        .getByTestId('user-marker'),
    ).toHaveAttribute('data-preset', 'car_top')

    await page.getByRole('radio', { name: 'Cupé azul' }).click()
    await expect(preview).toHaveAttribute('data-preset', 'car_blue_coupe')
    await page.getByRole('button', { name: 'Guardar marcador' }).click()
    await expect(
      page.getByText('Listo. Tu marcador quedó guardado.'),
    ).toBeVisible()

    await page.reload()
    await openMarkerSettings(page)
    await expect(
      page.getByRole('radio', { name: 'Cupé azul' }),
    ).toHaveAttribute('aria-checked', 'true')
    await expect(
      page
        .getByTestId('marker-preview')
        .getByTestId('user-marker'),
    ).toHaveAttribute('data-preset', 'car_blue_coupe')
  } finally {
    if (userId) await deleteUser(userId)
  }
})

test('marcador: escala, rotación y restaurar flecha clásica', async ({ page }) => {
  test.setTimeout(120_000)
  const email = `marker-controls-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await login(page, email)
    await openMarkerSettings(page)

    const preview = page
      .getByTestId('marker-preview')
      .getByTestId('user-marker')

    await page.getByRole('slider', { name: 'Escala' }).evaluate((element) => {
      const input = element as HTMLInputElement
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set
      setter?.call(input, '2')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await expect(preview).toHaveAttribute('data-scale', '2')

    await page.getByRole('radio', { name: /Punta arriba/ }).click()
    await expect(preview).toHaveAttribute('data-anchor', 'top')

    await page
      .getByRole('checkbox', { name: /Girar con la dirección/ })
      .uncheck()
    await expect(preview).toHaveAttribute('data-rotation', '0')
    await page.waitForTimeout(900)
    await expect(preview).toHaveAttribute('data-rotation', '0')

    await page.getByRole('button', { name: 'Guardar marcador' }).click()
    await expect(
      page.getByText('Listo. Tu marcador quedó guardado.'),
    ).toBeVisible()

    await page.reload()
    await openMarkerSettings(page)
    await expect(page.getByRole('slider', { name: 'Escala' })).toHaveValue('2')
    await expect(
      page.getByRole('radio', { name: /Punta arriba/ }),
    ).toHaveAttribute('aria-checked', 'true')
    await expect(
      page.getByRole('checkbox', { name: /Girar con la dirección/ }),
    ).not.toBeChecked()

    await page
      .getByRole('button', { name: 'Restaurar flecha clásica' })
      .click()
    await expect(
      page.getByText(
        'Flecha clásica lista. Pulsa Guardar marcador para aplicarla.',
      ),
    ).toBeVisible()
    await expect(
      page.getByRole('radio', { name: 'Flecha' }),
    ).toHaveAttribute('aria-checked', 'true')
    await expect(
      page.getByRole('radio', { name: /Centro/ }),
    ).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByRole('slider', { name: 'Escala' })).toHaveValue('1')
    await expect(
      page.getByRole('checkbox', { name: /Girar con la dirección/ }),
    ).toBeChecked()

    await page.getByRole('button', { name: 'Guardar marcador' }).click()
    await page.reload()
    await openMarkerSettings(page)
    await expect(
      page.getByRole('radio', { name: 'Flecha' }),
    ).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByRole('slider', { name: 'Escala' })).toHaveValue('1')
    await expect(
      page.getByRole('checkbox', { name: /Girar con la dirección/ }),
    ).toBeChecked()
  } finally {
    if (userId) await deleteUser(userId)
  }
})

test('marcador: imagen personalizada, validaciones y caché offline', async ({
  page,
  context,
}) => {
  test.setTimeout(150_000)
  const email = `marker-png-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await login(page, email)
    await openMarkerSettings(page)

    const input = page.locator('input[type="file"]')

    await input.setInputFiles(JPEG_MARKER)
    await expect(
      page.getByText('Usa un archivo PNG o WebP válido.'),
    ).toBeVisible()

    await input.setInputFiles(SMALL_MARKER)
    await expect(
      page.getByText('La imagen debe medir entre 64 y 1024 px por lado.'),
    ).toBeVisible()

    await input.setInputFiles(LARGE_MARKER)
    await expect(
      page.getByText('La imagen debe medir entre 64 y 1024 px por lado.'),
    ).toBeVisible()

    await input.setInputFiles(OPAQUE_MARKER)
    await expect(
      page.getByText(
        'Esta imagen no tiene transparencia: se verá como un cuadrado sobre el mapa. Puedes guardarla igualmente.',
      ),
    ).toBeVisible()
    await expect(page.getByText('Sin transparencia', { exact: true })).toBeVisible()

    await input.setInputFiles(TRANSPARENT_MARKER)
    await expect(
      page.getByText('Con transparencia', { exact: true }),
    ).toBeVisible()
    await expect(
      page.getByText(
        'Esta imagen no tiene transparencia: se verá como un cuadrado sobre el mapa. Puedes guardarla igualmente.',
      ),
    ).toHaveCount(0)

    const previewImage = page
      .getByTestId('marker-preview')
      .locator('img')
      .first()
    await expect(previewImage).toHaveAttribute('src', /^blob:/)

    const alpha = await previewImage.evaluate(async (element) => {
      const image = element as HTMLImageElement
      if (!image.complete) {
        await new Promise((resolve) => {
          image.onload = resolve
          image.onerror = resolve
        })
      }
      const canvas = document.createElement('canvas')
      canvas.width = 256
      canvas.height = 256
      const ctx = canvas.getContext('2d')
      if (!ctx) return -1
      ctx.drawImage(image, 0, 0, 256, 256)
      return ctx.getImageData(0, 0, 1, 1).data[3]
    })
    expect(alpha).toBe(0)

    await page.getByRole('button', { name: 'Guardar marcador' }).click()
    await expect(
      page.getByText('Listo. Tu marcador quedó guardado.'),
    ).toBeVisible()

    await expect
      .poll(async () =>
        page.evaluate(
          () =>
            new Promise<boolean>((resolve) => {
              const request = indexedDB.open('keyval-store')
              request.onerror = () => resolve(false)
              request.onsuccess = () => {
                const database = request.result
                if (!database.objectStoreNames.contains('keyval')) {
                  resolve(false)
                  return
                }
                const transaction = database.transaction('keyval', 'readonly')
                const keys = transaction.objectStore('keyval').getAllKeys()
                keys.onerror = () => resolve(false)
                keys.onsuccess = () =>
                  resolve(
                    keys.result.some((key) =>
                      String(key).startsWith('nortia.marker.blob.'),
                    ),
                  )
              }
            }),
        ),
      )
      .toBe(true)

    await expect
      .poll(async () => previewImage.getAttribute('src'), { timeout: 10_000 })
      .toContain('/storage/v1/object/sign/markers/')

    await context.setOffline(true)
    await page.evaluate(() => window.dispatchEvent(new Event('offline')))

    await expect(previewImage).toHaveAttribute('src', /^blob:/, {
      timeout: 10_000,
    })

    await context.setOffline(false)
    await page.evaluate(() => window.dispatchEvent(new Event('online')))

    await page.getByRole('button', { name: 'Eliminar mi imagen' }).click()
    await expect(
      page.getByText('Listo. Tu imagen se eliminó.'),
    ).toBeVisible()
    await expect(
      page.getByRole('radio', { name: 'Flecha' }),
    ).toHaveAttribute('aria-checked', 'true')
  } finally {
    await context.setOffline(false)
    if (userId) await deleteUser(userId)
  }
})
