import { resolve } from 'node:path'
import { test, expect, type Page } from '@playwright/test'
import {
  createConfirmedUser,
  deleteUser,
  readEnv,
} from './helpers'

const PASSWORD = 'Nortia-local-2026'
const PHOTO = resolve(process.cwd(), 'e2e/assets/place-photo-1.jpg')

test.describe.configure({ mode: 'serial' })

function serviceHeaders() {
  const env = readEnv()
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY
  return {
    env,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
    },
  }
}

async function getPhotos(userId: string) {
  const { env, headers } = serviceHeaders()
  const response = await fetch(
    `${env.SUPABASE_URL}/rest/v1/photos?select=id,deleted_at&user_id=eq.${userId}`,
    { headers },
  )
  return (await response.json()) as Array<{
    id: string
    deleted_at: string | null
  }>
}

async function getTracks(userId: string) {
  const { env, headers } = serviceHeaders()
  const response = await fetch(
    `${env.SUPABASE_URL}/rest/v1/tracks?select=id,name,distance_m,duration_s&user_id=eq.${userId}`,
    { headers },
  )
  return (await response.json()) as Array<Record<string, unknown>>
}

async function login(
  page: Page,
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

async function createPlace(page: Page, name: string) {
  await page.goto('/places/new')
  await page.getByLabel('Título').fill(name)
  await page.getByLabel('Categoría').selectOption({ label: 'Parque' })
  await page.getByRole('button', { name: 'Guardar lugar' }).click()
  await expect(page).toHaveURL(/\/places\/[0-9a-f-]+$/, { timeout: 30_000 })
  await expect(
    page.getByRole('heading', { level: 1, name }),
  ).toBeVisible({ timeout: 30_000 })
}

test('datos offline: una foto se encola, muestra el indicador y se sube', async ({
  page,
  context,
}) => {
  test.setTimeout(300_000)
  const email = `offline-data-photo-${Date.now()}@nortia.local`
  const userId = await createConfirmedUser(email, PASSWORD)

  try {
    await login(page, email)
    await createPlace(page, 'Lugar con foto offline')

    await context.setOffline(true)
    await page.locator('input[type=file]').setInputFiles(PHOTO)
    await expect(page.getByText('Pendiente', { exact: true })).toBeVisible({
      timeout: 20_000,
    })

    const indicator = page.getByRole('button', {
      name: 'Pendientes de sincronizar',
    })
    await expect(indicator).toBeVisible()
    await expect(indicator).toContainText('1 pendiente')
    expect(await getPhotos(userId)).toHaveLength(0)

    await context.setOffline(false)
    await expect
      .poll(async () => (await getPhotos(userId)).length, { timeout: 30_000 })
      .toBe(1)
    await expect(page.getByText('Pendiente', { exact: true })).toBeHidden({
      timeout: 30_000,
    })
    await expect(indicator).toBeHidden({ timeout: 30_000 })

    await context.setOffline(true)
    await page.getByLabel('Solo local').check()
    await page.locator('input[type=file]').setInputFiles(PHOTO)
    await expect(
      page.getByRole('button', { name: 'Sincronizar' }),
    ).toBeVisible({ timeout: 20_000 })

    await context.setOffline(false)
    await page.waitForTimeout(3_000)
    expect(await getPhotos(userId)).toHaveLength(1)
    await expect(
      page.getByRole('button', { name: 'Sincronizar' }),
    ).toBeVisible()
  } finally {
    await context.setOffline(false)
    await deleteUser(userId)
  }
})

test('datos offline: recargar sin internet mantiene los lugares persistidos', async ({
  page,
  context,
}) => {
  test.setTimeout(300_000)
  const email = `offline-data-query-${Date.now()}@nortia.local`
  const userId = await createConfirmedUser(email, PASSWORD)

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

    await createPlace(page, 'Lugar persistido')
    await page.goto('/places')
    await expect(page.getByText('Lugar persistido')).toBeVisible()

    await page.waitForTimeout(2_000)
    await context.setOffline(true)
    await page.reload()

    await expect(page.getByText('Lugar persistido')).toBeVisible({
      timeout: 30_000,
    })
  } finally {
    await context.setOffline(false)
    await deleteUser(userId)
  }
})

test('recorridos: se guardan sin internet y se sincronizan al volver', async ({
  page,
  context,
}) => {
  test.setTimeout(300_000)
  const email = `offline-data-track-${Date.now()}@nortia.local`
  const userId = await createConfirmedUser(email, PASSWORD)

  try {
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ latitude: 24.1426, longitude: -110.3128 })
    await login(page, email)
    await page.goto('/tracks/record')
    await expect(
      page.getByRole('heading', { name: 'Grabar recorrido' }),
    ).toBeVisible()

    await page.getByLabel('Nombre').fill('Recorrido de prueba')
    await page.getByRole('button', { name: 'Empezar a grabar' }).click()
    await page.waitForTimeout(1_200)
    await context.setGeolocation({ latitude: 24.1436, longitude: -110.3118 })
    await page.waitForTimeout(1_500)
    await context.setGeolocation({ latitude: 24.1446, longitude: -110.3108 })
    await page.waitForTimeout(1_200)

    await context.setOffline(true)
    await page.getByRole('button', { name: 'Detener y guardar' }).click()
    await expect(
      page.getByRole('heading', { name: 'Recorridos', exact: true }),
    ).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText('Recorrido de prueba')).toBeVisible({
      timeout: 20_000,
    })
    await expect(page.getByText('Pendiente', { exact: true })).toBeVisible()
    expect(await getTracks(userId)).toHaveLength(0)

    await context.setOffline(false)
    await expect
      .poll(async () => (await getTracks(userId)).length, { timeout: 30_000 })
      .toBe(1)
    await expect(page.getByText('Sincronizado')).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.getByText('Pendiente', { exact: true })).toBeHidden({
      timeout: 30_000,
    })
  } finally {
    await context.setOffline(false)
    await deleteUser(userId)
  }
})
