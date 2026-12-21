import { resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import {
  clearMailFor,
  createConfirmedUser,
  deleteUser,
  readEnv,
} from './helpers'

const PASSWORD = 'Nortia-local-2026'
const OPAQUE_MARKER = resolve(
  process.cwd(),
  'e2e/assets/marker-opaque-64.png',
)
const JPEG_PHOTO = resolve(process.cwd(), 'e2e/assets/place-photo-1.jpg')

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

async function getMarkers(userId: string) {
  const { env, headers } = serviceHeaders()
  const response = await fetch(
    `${env.SUPABASE_URL}/rest/v1/poi_categories?select=id,slug,name_es,name_en,icon,user_id,image_path&user_id=eq.${userId}`,
    { headers },
  )
  return (await response.json()) as Array<Record<string, unknown>>
}

async function getMarkerStorageNames(userId: string) {
  const { env, headers } = serviceHeaders()
  const response = await fetch(
    `${env.SUPABASE_URL}/rest/v1/objects?select=name&bucket_id=eq.markers&name=like.${encodeURIComponent(`${userId}/%`)}`,
    {
      headers: { ...headers, 'Accept-Profile': 'storage' },
    },
  )
  return (await response.json()) as Array<{ name: string }>
}

async function getPlace(userId: string, placeId: string) {
  const { env, headers } = serviceHeaders()
  const response = await fetch(
    `${env.SUPABASE_URL}/rest/v1/saved_places?select=id,name,category_id&id=eq.${placeId}&user_id=eq.${userId}`,
    { headers },
  )
  return (await response.json()) as Array<Record<string, unknown>>
}

test('marcadores: crear con imagen, usar en un lugar, editar y eliminar', async ({
  page,
}) => {
  test.setTimeout(180_000)
  const email = `place-markers-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await page.addInitScript(() => {
      localStorage.setItem('nortia.locale', 'es')
      localStorage.removeItem('nortia.map.preferences')
    })

    await login(page, email)
    await page.goto('/places/markers')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Mis marcadores' }),
    ).toBeVisible()
    await expect(page.getByText('Todavía no tienes marcadores')).toBeVisible()

    await page.getByRole('button', { name: 'Nuevo marcador' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nuevo marcador' })
    await expect(dialog).toBeVisible()

    await dialog.getByRole('button', { name: 'Guardar marcador' }).click()
    await expect(
      dialog.getByText('Escribe un nombre para el marcador.'),
    ).toBeVisible()

    await dialog.getByLabel('Nombre del marcador').fill('Mirador con foto')
    await dialog.getByRole('button', { name: 'Mirador' }).click()
    await expect(
      dialog.getByRole('button', { name: 'Mirador' }),
    ).toHaveAttribute('aria-pressed', 'true')
    await dialog
      .locator('input[type=file]')
      .setInputFiles(OPAQUE_MARKER)
    await expect(
      dialog.getByRole('button', { name: 'Cambiar imagen' }),
    ).toBeVisible()
    await expect(
      dialog.getByAltText('Vista previa del marcador'),
    ).toBeVisible()
    await dialog.getByRole('button', { name: 'Guardar marcador' }).click()

    await expect(dialog).toBeHidden()
    await expect(
      page.getByRole('heading', { level: 2, name: 'Mirador con foto' }),
    ).toBeVisible()
    await expect(page.getByText('0 lugares')).toBeVisible()
    await expect(page.locator('article img')).toBeVisible()

    await expect.poll(async () => (await getMarkers(userId!)).length).toBe(1)
    const marker = (await getMarkers(userId!))[0]
    const markerId = marker.id as string
    expect(marker).toMatchObject({
      name_es: 'Mirador con foto',
      name_en: 'Mirador con foto',
      icon: 'binoculars',
      user_id: userId,
    })
    expect(String(marker.slug)).toMatch(/^personal-/)
    expect(String(marker.image_path)).toMatch(
      new RegExp(`^${userId}/place-markers/${markerId}-[0-9a-f-]+\\.png$`),
    )
    expect(await getMarkerStorageNames(userId)).toHaveLength(1)

    await page.goto('/places/new')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Nuevo lugar' }),
    ).toBeVisible()
    await expect(
      page.locator('optgroup[label="Mis marcadores"] option'),
    ).toHaveText(['Mirador con foto'])
    await page.getByLabel('Título').fill('Lugar con mirador')
    await page.getByLabel('Categoría').selectOption({
      label: 'Mirador con foto',
    })
    await page.getByRole('button', { name: 'Guardar lugar' }).click()
    await expect(page).toHaveURL(/\/places\/[0-9a-f-]+$/, {
      timeout: 30_000,
    })
    const placeId = page.url().split('/').pop() as string
    await expect(
      page.getByRole('heading', { level: 1, name: 'Lugar con mirador' }),
    ).toBeVisible()
    await expect(
      page.getByText('Mirador con foto', { exact: true }),
    ).toBeVisible()
    await expect
      .poll(async () => (await getPlace(userId!, placeId))[0]?.category_id)
      .toBe(markerId)

    await page.goto('/places')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Mis lugares' }),
    ).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'Mis marcadores' }),
    ).toBeVisible()
    await expect(
      page.getByText('Mirador con foto', { exact: true }).first(),
    ).toBeVisible()

    await page.goto('/map')
    await expect
      .poll(async () =>
        page.evaluate(
          ({
            targetPlaceId,
            targetMarkerId,
          }: {
            targetPlaceId: string
            targetMarkerId: string
          }) => {
            const map = (
              window as unknown as {
                __nortiaMap?: {
                  querySourceFeatures: (id: string) => Array<{
                    properties?: Record<string, unknown>
                  }>
                  hasImage: (id: string) => boolean
                }
              }
            ).__nortiaMap
            if (!map) return false
            const imageId = `saved-place-normal-${targetMarkerId}`
            const feature = map
              .querySourceFeatures('nortia-saved-places')
              .find((item) => item.properties?.id === targetPlaceId)
            return (
              feature?.properties?.imageId === imageId &&
              map.hasImage(imageId)
            )
          },
          { targetPlaceId: placeId, targetMarkerId: markerId },
        ),
      )
      .toBe(true)

    await page.goto('/places/markers')
    await expect(
      page.getByRole('heading', { level: 2, name: 'Mirador con foto' }),
    ).toBeVisible()
    await expect(page.getByText('1 lugar')).toBeVisible()

    await page
      .getByRole('button', { name: 'Editar Mirador con foto' })
      .click()
    const editDialog = page.getByRole('dialog', { name: 'Editar marcador' })
    await expect(editDialog).toBeVisible()
    await editDialog.getByLabel('Nombre del marcador').fill('Mirador editado')
    await editDialog.getByRole('button', { name: 'Quitar imagen' }).click()
    await expect(
      editDialog.getByAltText('Vista previa del marcador'),
    ).toHaveCount(0)
    await editDialog
      .getByRole('button', { name: 'Guardar marcador' })
      .click()
    await expect(editDialog).toBeHidden()
    await expect(
      page.getByRole('heading', { level: 2, name: 'Mirador editado' }),
    ).toBeVisible()
    await expect
      .poll(async () => (await getMarkers(userId!))[0]?.name_es)
      .toBe('Mirador editado')
    expect((await getMarkers(userId!))[0]?.image_path).toBeNull()
    await expect
      .poll(async () => (await getMarkerStorageNames(userId!)).length)
      .toBe(0)

    await page
      .getByRole('button', { name: 'Eliminar Mirador editado' })
      .click()
    const deleteDialog = page.getByRole('dialog', {
      name: '¿Eliminar este marcador?',
    })
    await expect(deleteDialog).toBeVisible()
    await expect(
      deleteDialog.getByText(
        'Se usa en 1 lugar. Ese lugar quedará sin marcador y volverá al icono genérico.',
      ),
    ).toBeVisible()
    await deleteDialog.getByRole('button', { name: 'Sí, eliminar' }).click()
    await expect(deleteDialog).toBeHidden()
    await expect(page.getByText('Todavía no tienes marcadores')).toBeVisible()
    await expect.poll(async () => (await getMarkers(userId!)).length).toBe(0)
    await expect
      .poll(async () => (await getPlace(userId!, placeId))[0]?.category_id)
      .toBeNull()
  } finally {
    if (userId) await deleteUser(userId)
    await clearMailFor(email)
  }
})

test('marcadores: valida la imagen y permite crearlo desde el formulario', async ({
  page,
}) => {
  test.setTimeout(180_000)
  const email = `place-markers-form-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await page.addInitScript(() => {
      localStorage.setItem('nortia.locale', 'es')
      localStorage.removeItem('nortia.map.preferences')
    })

    await login(page, email)
    await page.goto('/places/new')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Nuevo lugar' }),
    ).toBeVisible()

    await page.getByRole('button', { name: 'Crear marcador' }).click()
    const dialog = page.getByRole('dialog', { name: 'Nuevo marcador' })
    await expect(dialog).toBeVisible()
    await dialog.getByLabel('Nombre del marcador').fill('Casa')
    await dialog.locator('input[type=file]').setInputFiles(JPEG_PHOTO)
    await expect(
      dialog.getByText('Usa un archivo PNG o WebP válido.'),
    ).toBeVisible()
    await dialog.getByRole('button', { name: 'Guardar marcador' }).click()
    await expect(dialog).toBeHidden()

    const select = page.locator('#place-category')
    await expect(select).toHaveValue(/^personal-/)
    await expect(select.locator('option:checked')).toHaveText('Casa')

    await expect.poll(async () => (await getMarkers(userId!)).length).toBe(1)
    expect((await getMarkers(userId!))[0]).toMatchObject({
      name_es: 'Casa',
      name_en: 'Casa',
      icon: 'map-pin',
      image_path: null,
    })
  } finally {
    if (userId) await deleteUser(userId)
    await clearMailFor(email)
  }
})
