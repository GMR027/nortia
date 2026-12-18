import { resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import {
  clearMailFor,
  createConfirmedUser,
  deleteUser,
  readEnv,
} from './helpers'

const PASSWORD = 'Nortia-local-2026'
const PHOTO_ONE = resolve(process.cwd(), 'e2e/assets/place-photo-1.jpg')
const PHOTO_TWO = resolve(process.cwd(), 'e2e/assets/place-photo-2.jpg')

function serviceHeaders() {
  const env = readEnv()
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY
  return {
    env,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    },
  }
}

async function login(page: Page, email: string) {
  await page.goto('/login')
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })
}

async function getPlace(userId: string, placeId: string) {
  const { env, headers } = serviceHeaders()
  const response = await fetch(
    `${env.SUPABASE_URL}/rest/v1/saved_places?select=id,name,tags,is_favorite,category_id&id=eq.${placeId}&user_id=eq.${userId}`,
    { headers },
  )
  return (await response.json()) as Array<Record<string, unknown>>
}

async function getPhotos(userId: string) {
  const { env, headers } = serviceHeaders()
  const response = await fetch(
    `${env.SUPABASE_URL}/rest/v1/photos?select=id,place_id,status,object_path,deleted_at&user_id=eq.${userId}`,
    { headers },
  )
  return (await response.json()) as Array<Record<string, unknown>>
}

async function getStorageNames(userId: string) {
  const { env, headers } = serviceHeaders()
  const response = await fetch(
    `${env.SUPABASE_URL}/rest/v1/objects?select=name&bucket_id=eq.place-photos&name=like.${encodeURIComponent(`${userId}/%`)}`,
    {
      headers: { ...headers, 'Accept-Profile': 'storage' },
    },
  )
  return (await response.json()) as Array<{ name: string }>
}

async function getReports(userId: string) {
  const { env, headers } = serviceHeaders()
  const response = await fetch(
    `${env.SUPABASE_URL}/rest/v1/photo_reports?select=photo_id,source,reason&reporter_id=eq.${userId}`,
    { headers },
  )
  return (await response.json()) as Array<Record<string, unknown>>
}

test('lugares: crear con dos fotos, editar, reportar y borrar', async ({ page }) => {
  test.setTimeout(180_000)
  const email = `places-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await page.addInitScript(() => {
      localStorage.setItem('nortia.locale', 'es')
      localStorage.removeItem('nortia.map.preferences')
    })

    await login(page, email)
    await page.getByRole('link', { name: 'Ajustes' }).click()
    await expect(page).toHaveURL(/\/settings\/profile$/)
    await page
      .getByRole('navigation', { name: 'Secciones de ajustes' })
      .getByRole('link', { name: 'Mis lugares', exact: true })
      .click()
    await expect(page).toHaveURL(/\/places$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Mis lugares' })).toBeVisible()

    await page.getByRole('link', { name: 'Nuevo lugar' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Nuevo lugar' })).toBeVisible()

    await page.getByLabel('Título').fill('Mirador de Prueba')
    await page.getByLabel('Descripción').fill('Un mirador con vista a la bahía.')
    await page.getByLabel('Categoría').selectOption({ label: 'Mirador' })
    await page.getByLabel('Dirección').fill('Av. del Poeta s/n, La Paz')
    await page.getByRole('checkbox').check()
    const tags = page.getByLabel('Etiquetas').last()
    await tags.fill('Vista')
    await tags.press('Enter')
    await tags.fill('Atardecer')
    await tags.press('Enter')
    await page.locator('input[type=file]').setInputFiles([PHOTO_ONE, PHOTO_TWO])
    await expect(page.getByText('2 / 10')).toBeVisible()
    await page.getByRole('button', { name: 'Guardar lugar' }).click()

    await expect(page).toHaveURL(/\/places\/[0-9a-f-]+$/, { timeout: 30_000 })
    const placeId = page.url().split('/').pop() as string
    await expect(
      page.getByRole('heading', { level: 1, name: 'Mirador de Prueba' }),
    ).toBeVisible()

    const place = await getPlace(userId, placeId)
    expect(place[0]).toMatchObject({
      name: 'Mirador de Prueba',
      tags: ['Vista', 'Atardecer'],
      is_favorite: true,
    })
    expect(await getPhotos(userId)).toHaveLength(2)
    expect(await getStorageNames(userId)).toHaveLength(2)

    await page.goto('/map')
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const map = (
            window as unknown as {
              __nortiaMap?: {
                querySourceFeatures: (id: string) => Array<{
                  properties?: Record<string, unknown>
                }>
              }
            }
          ).__nortiaMap
          if (!map) return 0
          return map
            .querySourceFeatures('nortia-saved-places')
            .filter((feature) => feature.properties?.variant === 'favorite')
            .length
        }),
      )
      .toBeGreaterThan(0)

    await page.goto(`/places/${placeId}`)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Mirador de Prueba' }),
    ).toBeVisible()

    await page.getByRole('link', { name: 'Editar' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Editar lugar' })).toBeVisible()
    await page.getByLabel('Título').fill('Mirador Editado')
    await page.getByRole('button', { name: 'Guardar lugar' }).click()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Mirador Editado' }),
    ).toBeVisible()
    await expect.poll(async () => (await getPlace(userId!, placeId))[0]?.name).toBe(
      'Mirador Editado',
    )

    await page.getByRole('button', { name: 'Favorito' }).click()
    await expect
      .poll(async () => (await getPlace(userId!, placeId))[0]?.is_favorite)
      .toBe(false)

    await page.getByRole('button', { name: /Foto de Mirador Editado/ }).first().click()
    await page.getByRole('button', { name: 'Quitar foto' }).click()
    await page.getByRole('button', { name: 'Sí, quitarla' }).click()
    await expect
      .poll(async () => (await getPhotos(userId!)).filter((photo) => photo.deleted_at).length)
      .toBe(1)

    await page.getByRole('button', { name: /Foto de Mirador Editado/ }).first().click()
    await page.getByRole('button', { name: 'Reportar' }).click()
    await expect(
      page.getByRole('heading', { name: 'Reportar foto' }),
    ).toBeVisible()
    await page.getByRole('radio', { name: 'Spam' }).check()
    await page.getByRole('button', { name: 'Enviar reporte' }).click()
    await expect(page.getByText('Gracias. Revisaremos la foto.')).toBeVisible()

    const reports = await getReports(userId)
    expect(reports[0]).toMatchObject({ source: 'user', reason: 'spam' })

    await page
      .locator('[aria-labelledby="report-photo-title"]')
      .getByRole('button', { name: 'Cerrar' })
      .last()
      .click()
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Eliminar' }).click()
    await page.getByRole('button', { name: 'Sí, eliminar' }).click()
    await expect(page).toHaveURL(/\/places$/, { timeout: 30_000 })
    expect(await getPlace(userId, placeId)).toHaveLength(0)
    await expect.poll(async () => (await getPhotos(userId!)).length).toBe(0)
    await expect.poll(async () => (await getStorageNames(userId!)).length).toBe(0)
  } finally {
    if (userId) await deleteUser(userId)
    await clearMailFor(email)
  }
})

test('lugares: el dueño ve los estados de moderación y los motivos nuevos', async ({
  page,
}) => {
  test.setTimeout(180_000)
  const email = `moderation-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await page.addInitScript(() => {
      localStorage.setItem('nortia.locale', 'es')
      localStorage.removeItem('nortia.map.preferences')
    })

    await login(page, email)
    await page.goto('/places/new')
    await page.getByLabel('Título').fill('Foto moderada')
    await page.getByLabel('Categoría').selectOption({ label: 'Mirador' })
    await page.locator('input[type=file]').setInputFiles(PHOTO_ONE)
    await expect(page.getByText('1 / 10')).toBeVisible()
    await page.getByRole('button', { name: 'Guardar lugar' }).click()
    await expect(page).toHaveURL(/\/places\/[0-9a-f-]+$/, { timeout: 30_000 })
    const placeId = page.url().split('/').pop() as string
    const [photo] = await getPhotos(userId)
    const photoId = photo?.id as string

    await expect(page.getByText('En revisión')).toBeVisible()

    const { env, headers } = serviceHeaders()
    const setStatus = (status: string) =>
      fetch(`${env.SUPABASE_URL}/rest/v1/photos?id=eq.${photoId}`, {
        method: 'PATCH',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({ status }),
      })

    await setStatus('flagged')
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Foto moderada' })).toBeVisible()
    await expect(page.getByText('Reportada')).toBeVisible()

    await page.getByRole('button', { name: /Foto de Foto moderada/ }).click()
    await page.getByRole('button', { name: 'Reportar' }).click()
    for (const reason of ['Desnudos', 'Violencia', 'Spam', 'Otro']) {
      await expect(page.getByRole('radio', { name: reason })).toBeVisible()
    }
    await page
      .locator('[aria-labelledby="report-photo-title"]')
      .getByRole('button', { name: 'Cerrar' })
      .click()
    await page.keyboard.press('Escape')

    await setStatus('rejected')
    await page.reload()
    await expect(page.getByText('Rechazada')).toBeVisible()

    await setStatus('approved')
    await page.reload()
    await expect(page.getByText('Aprobada')).toBeVisible()

    await page.getByRole('button', { name: 'Eliminar' }).click()
    await page.getByRole('button', { name: 'Sí, eliminar' }).click()
    await expect(page).toHaveURL(/\/places$/, { timeout: 30_000 })
    expect(await getPlace(userId, placeId)).toHaveLength(0)
  } finally {
    if (userId) await deleteUser(userId)
    await clearMailFor(email)
  }
})

test('lugares: guarda sin internet y sincroniza al volver', async ({ page, context }) => {
  test.setTimeout(180_000)
  const email = `offline-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await page.addInitScript(() => {
      localStorage.setItem('nortia.locale', 'es')
      localStorage.removeItem('nortia.map.preferences')
    })

    await login(page, email)
    await page.goto('/places/new')
    await page.getByLabel('Título').fill('Lugar sin conexión')
    await page.getByLabel('Descripción').fill('Guardado localmente.')
    await page.getByLabel('Categoría').selectOption({ label: 'Parque' })
    await page.getByLabel('Dirección').fill('Parque Central, La Paz')
    await page.locator('input[type=file]').setInputFiles(PHOTO_ONE)
    await expect(page.getByText('1 / 10')).toBeVisible()

    await context.setOffline(true)
    await page.getByRole('button', { name: 'Guardar lugar' }).click()

    await expect(page).toHaveURL(/\/places$/, { timeout: 30_000 })
    await expect(page.getByText('Pendiente de subir')).toBeVisible()
    expect(await getPlace(userId, '00000000-0000-0000-0000-000000000000')).toHaveLength(0)

    await context.setOffline(false)
    await expect(page.getByText('Pendiente de subir')).toBeHidden({ timeout: 30_000 })
    await expect(
      page.getByText('Guardado en este dispositivo. Se subirá cuando vuelva internet.'),
    ).toBeHidden()
    await expect(
      page.getByRole('heading', { name: 'Lugar sin conexión' }),
    ).toBeVisible()

    const { env, headers } = serviceHeaders()
    const rows = (await (
      await fetch(
        `${env.SUPABASE_URL}/rest/v1/saved_places?select=id,name&user_id=eq.${userId}`,
        { headers },
      )
    ).json()) as Array<{ id: string }>
    expect(rows).toHaveLength(1)
    expect(rows[0]?.name).toBe('Lugar sin conexión')
    expect(await getPhotos(userId)).toHaveLength(1)
    expect(await getStorageNames(userId)).toHaveLength(1)
  } finally {
    if (userId) await deleteUser(userId)
    await clearMailFor(email)
  }
})

test('lugares: sin sesión pide entrar', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('nortia.locale', 'es')
  })

  await page.goto('/places')
  await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 })
})
