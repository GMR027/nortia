import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { createConfirmedUser, deleteUser } from './helpers'

const PASSWORD = 'Nortia-local-2026'

async function login(page: Page, email: string) {
  await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
  await page.goto('/login')
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })
}

async function installFakeGeolocation(page: Page) {
  await page.addInitScript(() => {
    const current = {
      lat: 24.1426,
      lng: -110.3128,
      altitude: 100,
      heading: 0,
      speed: 1.4,
    }
    const watchers = new Map<
      number,
      (position: GeolocationPosition) => void
    >()
    let nextId = 0

    const makePosition = () =>
      ({
        coords: {
          latitude: current.lat,
          longitude: current.lng,
          accuracy: 8,
          altitude: current.altitude,
          altitudeAccuracy: 5,
          heading: current.heading,
          speed: current.speed,
        },
        timestamp: Date.now(),
      }) as GeolocationPosition

    ;(
      window as unknown as {
        __setFakeTrackGeo: (
          lat: number,
          lng: number,
          altitude: number,
          heading?: number,
          speed?: number,
        ) => void
      }
    ).__setFakeTrackGeo = (lat, lng, altitude, heading = 0, speed = 1.4) => {
      current.lat = lat
      current.lng = lng
      current.altitude = altitude
      current.heading = heading
      current.speed = speed
      const position = makePosition()
      for (const watcher of watchers.values()) watcher(position)
    }

    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: (success: (position: GeolocationPosition) => void) => {
          const id = ++nextId
          watchers.set(id, success)
          success(makePosition())
          return id
        },
        clearWatch: (id: number) => watchers.delete(id),
        getCurrentPosition: (success: (position: GeolocationPosition) => void) => {
          success(makePosition())
        },
      },
    })
  })
}

async function move(
  page: Page,
  lat: number,
  lng: number,
  altitude: number,
  heading = 0,
) {
  await page.evaluate(
    ({ lat, lng, altitude, heading }) => {
      ;(
        window as unknown as {
          __setFakeTrackGeo?: (
            lat: number,
            lng: number,
            altitude: number,
            heading?: number,
          ) => void
        }
      ).__setFakeTrackGeo?.(lat, lng, altitude, heading)
    },
    { lat, lng, altitude, heading },
  )
}

test('recorridos: grabar, pausar, detalle con pendiente y borrar', async ({
  page,
}) => {
  test.setTimeout(180_000)
  const email = `tracks-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await installFakeGeolocation(page)
    await login(page, email)

    await page.goto('/tracks')
    await page.getByRole('link', { name: 'Grabar un recorrido' }).click()
    await expect(
      page.getByRole('heading', { name: 'Grabar recorrido' }),
    ).toBeVisible()

    await page.getByLabel('Nombre').fill('Caminata con altitud')
    await page.getByRole('button', { name: 'Empezar a grabar' }).click()
    await expect(page.getByText('Grabando…')).toBeVisible()

    await move(page, 24.1428, -110.3125, 101, 10)
    await page.waitForTimeout(250)
    await move(page, 24.1432, -110.3118, 105, 20)
    await page.waitForTimeout(250)
    await move(page, 24.1436, -110.311, 111, 30)
    await page.waitForTimeout(250)

    // Ocultar la app sin Wake Lock debe pausar la grabación.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'hidden',
      })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await expect(page.getByText('Pausado', { exact: true })).toBeVisible()
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'visible',
      })
      document.dispatchEvent(new Event('visibilitychange'))
    })

    await page.getByRole('button', { name: 'Reanudar' }).click()
    await expect(page.getByText('Grabando…')).toBeVisible()

    await move(page, 24.144, -110.3104, 113, 35)
    await page.waitForTimeout(250)
    await page.getByRole('button', { name: 'Pausar' }).click()
    await expect(page.getByText('Pausado', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Reanudar' }).click()
    await move(page, 24.1444, -110.3098, 112, 40)
    await page.waitForTimeout(300)

    await page.getByRole('button', { name: 'Detener y guardar' }).click()
    await expect(
      page.getByRole('heading', { name: 'Recorridos', exact: true }),
    ).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText('Caminata con altitud')).toBeVisible()

    await page
      .getByRole('link', { name: 'Caminata con altitud' })
      .first()
      .click()
    await expect(page.getByTestId('track-detail')).toBeVisible()
    await expect(page.getByTestId('track-polyline')).toBeVisible()
    await expect
      .poll(
        async () =>
          Number(
            await page
              .getByTestId('track-polyline')
              .getAttribute('data-segments'),
          ),
        { timeout: 10_000 },
      )
      .toBeGreaterThan(0)
    await expect(page.getByTestId('elevation-chart')).toBeVisible({
      timeout: 10_000,
    })
    await expect(page.getByText('Perfil de elevación')).toBeVisible()
    await expect(page.getByText('Pronunciado')).toBeVisible()

    await page.getByRole('link', { name: 'Volver a recorridos' }).click()
    await expect(page.getByText('Sincronizado')).toBeVisible({
      timeout: 20_000,
    })
    await expect(page.getByText('Pendiente', { exact: true })).toBeHidden({
      timeout: 20_000,
    })
    await page.getByRole('button', { name: 'Borrar' }).first().click()
    await page.getByRole('button', { name: 'Sí, borrarlo' }).click()
    await expect(page.getByText('Caminata con altitud')).toHaveCount(0, {
      timeout: 20_000,
    })
  } finally {
    if (userId) await deleteUser(userId)
  }
})
