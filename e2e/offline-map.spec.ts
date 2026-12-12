import { test, expect } from './fixtures'
import {
  createConfirmedUser,
  deleteUser,
  getOfflineDownload,
  getOfflineRegion,
  setPerformanceMode,
} from './helpers'

const PASSWORD = 'Nortia-local-2026'

// Las descargas son pesadas; las hacemos en serie para no quitar CPU al resto
// de pruebas de navegación.
test.describe.configure({ mode: 'serial' })

async function login(
  page: import('@playwright/test').Page,
  email: string,
  options: { serviceWorker?: boolean } = {},
) {
  await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
  await page.goto(options.serviceWorker ? '/login?sw=1' : '/login')
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })
}

async function openOfflineSettings(page: import('@playwright/test').Page) {
  await page.goto('/settings/offline')
  await expect(
    page.getByRole('heading', { name: 'Mapas sin conexión' }),
  ).toBeVisible()
}

function regionCard(page: import('@playwright/test').Page, name: string) {
  return page.locator('article').filter({ hasText: name })
}

test('mapas offline: descarga una región y la usa sin internet', async ({
  page,
  context,
}) => {
  test.setTimeout(600_000)
  const email = `offline-download-${Date.now()}@nortia.local`
  const userId = await createConfirmedUser(email, PASSWORD)
  const region = await getOfflineRegion('centro-la-paz')

  try {
    await login(page, email, { serviceWorker: true })
    await expect
      .poll(
        async () =>
          page.evaluate(() => Boolean(navigator.serviceWorker?.controller)),
        { timeout: 20_000 },
      )
      .toBe(true)
    await page.waitForTimeout(1_000)
    await openOfflineSettings(page)

    const card = regionCard(page, 'Centro de La Paz')
    await expect(card).toBeVisible()
    await card.getByRole('button', { name: 'Descargar' }).click()
    await expect(card.getByText('Descargada')).toBeVisible({
      timeout: 480_000,
    })

    expect(region).not.toBeNull()
    if (region) {
      await expect
        .poll(async () => (await getOfflineDownload(userId, region.id))?.status)
        .toBe('ready')
    }

    await page.goto('/map')
    await page.waitForFunction(
      () =>
        Boolean(
          (
            window as unknown as {
              __nortiaMap?: { isStyleLoaded: () => boolean }
            }
          ).__nortiaMap?.isStyleLoaded(),
        ),
      null,
      { timeout: 30_000 },
    )
    await page.waitForTimeout(2_000)

    await context.setOffline(true)
    await page.evaluate(() => window.dispatchEvent(new Event('offline')))

    await expect(page.getByText('Modo offline activo')).toBeVisible({
      timeout: 15_000,
    })
    await expect
      .poll(
        async () =>
          page.evaluate(
            () =>
              (
                window as unknown as {
                  __nortiaOffline?: { offlineStyle: boolean }
                }
              ).__nortiaOffline?.offlineStyle ?? false,
          ),
        { timeout: 15_000 },
      )
      .toBe(true)
    await expect
      .poll(
        async () =>
          page.evaluate(
            () =>
              (
                window as unknown as {
                  __nortiaOffline?: { cacheHits: number; offlineStyle: boolean }
                }
              ).__nortiaOffline?.cacheHits ?? 0,
          ),
        { timeout: 20_000 },
      )
      .toBeGreaterThan(0)

    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const map = (
              window as unknown as {
                __nortiaMap?: {
                  getStyle: () => {
                    glyphs?: string
                    sources: Record<string, { tiles?: string[] }>
                  }
                }
              }
            ).__nortiaMap
            return map?.getStyle().glyphs ?? ''
          }),
      )
      .toBe('nortia://glyph/{fontstack}/{range}.pbf')

    await page.getByLabel('Estilo del mapa').selectOption('satellite')
    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const map = (
              window as unknown as {
                __nortiaMap?: {
                  getStyle: () => {
                    sources: Record<string, { tiles?: string[] }>
                  }
                }
              }
            ).__nortiaMap
            return map?.getStyle().sources.satellite?.tiles?.[0] ?? ''
          }),
        { timeout: 20_000 },
      )
      .toBe('nortia://satellite/{z}/{x}/{y}')

    await page.reload()
    await expect(page.getByText('Modo offline activo')).toBeVisible({
      timeout: 30_000,
    })
    await expect
      .poll(
        async () =>
          page.evaluate(
            () =>
              (
                window as unknown as {
                  __nortiaOffline?: { cacheHits: number }
                }
              ).__nortiaOffline?.cacheHits ?? 0,
          ),
        { timeout: 30_000 },
      )
      .toBeGreaterThan(0)
  } finally {
    await context.setOffline(false)
    await deleteUser(userId)
  }
})

test('mapas offline: el perfil rápido bloquea una región de más de 200 MB', async ({
  page,
}) => {
  test.setTimeout(300_000)
  const email = `offline-quota-${Date.now()}@nortia.local`
  const userId = await createConfirmedUser(email, PASSWORD)
  await setPerformanceMode(userId, 'fast')

  try {
    await login(page, email)
    await openOfflineSettings(page)

    await expect(page.getByText('Perfil rápido · 200 MB')).toBeVisible()
    const card = regionCard(page, 'Baja California Sur')
    await expect(card.getByText('Pendiente')).toBeVisible()
    await expect(card.getByRole('button', { name: 'Descargar' })).toBeDisabled()
    await expect(
      card.getByText(/no cabe en el espacio que te queda/i),
    ).toBeVisible()
  } finally {
    await deleteUser(userId)
  }
})

test('mapas offline: elimina una descarga y libera la caché', async ({ page }) => {
  test.setTimeout(600_000)
  const email = `offline-delete-${Date.now()}@nortia.local`
  const userId = await createConfirmedUser(email, PASSWORD)
  const region = await getOfflineRegion('centro-la-paz')

  try {
    await login(page, email)
    await openOfflineSettings(page)

    const card = regionCard(page, 'Centro de La Paz')
    await card.getByRole('button', { name: 'Descargar' }).click()
    await expect(card.getByText('Descargada')).toBeVisible({
      timeout: 480_000,
    })

    await card.getByRole('button', { name: 'Eliminar' }).click()
    await expect(
      page.getByRole('heading', { name: '¿Eliminar esta descarga?' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Eliminar descarga' }).click()

    await expect(card.getByText('Pendiente')).toBeVisible({
      timeout: 30_000,
    })

    if (region) {
      await expect
        .poll(async () => getOfflineDownload(userId, region.id))
        .toBeNull()
    }

    await expect
      .poll(async () =>
        page.evaluate(async () => {
          const keys = await caches.keys()
          return keys.filter((key) => key.startsWith('nortia-offline-')).length
        }),
      )
      .toBe(0)
  } finally {
    await deleteUser(userId)
  }
})

test('mapas offline: dibuja una zona privada y la descarga', async ({ page }) => {
  test.setTimeout(600_000)
  const email = `offline-custom-${Date.now()}@nortia.local`
  const userId = await createConfirmedUser(email, PASSWORD)

  try {
    await login(page, email)
    await openOfflineSettings(page)

    await page.getByRole('button', { name: 'Dibujar zona' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    const canvas = dialog.locator('canvas')
    await expect(canvas).toBeVisible()
    await page.waitForTimeout(2_500)

    const box = await canvas.boundingBox()
    if (!box) throw new Error('No se encontró el mapa para dibujar la zona.')

    await page.mouse.click(
      box.x + box.width * 0.45,
      box.y + box.height * 0.45,
    )
    await page.waitForTimeout(300)
    await page.mouse.click(
      box.x + box.width * 0.55,
      box.y + box.height * 0.55,
    )
    await expect(dialog.getByText(/Tamaño estimado:/)).toBeVisible()

    await dialog.getByLabel('Nombre de la zona').fill('Zona de prueba')
    await dialog.getByRole('button', { name: 'Crear y descargar' }).click()
    await expect(dialog).toBeHidden({ timeout: 30_000 })

    const card = regionCard(page, 'Zona de prueba')
    await expect(card).toBeVisible({ timeout: 30_000 })
    await expect(card.getByText('Tu zona')).toBeVisible()
    await expect(card.getByText('Descargada')).toBeVisible({
      timeout: 480_000,
    })
  } finally {
    await deleteUser(userId)
  }
})
