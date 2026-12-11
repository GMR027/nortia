import { expect, test } from './fixtures'
import {
  clearMailFor,
  createConfirmedUser,
  deleteUser,
  readEnv,
} from './helpers'

const PASSWORD = 'Nortia-local-2026'

test('mapa: estilos, 3D, créditos, click y preferencias de invitado', async ({ page }) => {
  test.setTimeout(120_000)

  await page.addInitScript(() => {
    localStorage.setItem('nortia.locale', 'es')
    if (!sessionStorage.getItem('nortia.map.test.seeded')) {
      localStorage.removeItem('nortia.map.preferences')
      sessionStorage.setItem('nortia.map.test.seeded', '1')
    }
  })

  await page.goto('/map')
  await expect(page.getByRole('heading', { name: 'Nortia está despegando 🚀' })).toBeVisible()
  await expect(page.locator('.maplibregl-canvas')).toBeVisible()
  await expect(
    page.getByRole('link', { name: '© OpenStreetMap contributors' }),
  ).toBeVisible()

  const canvas = await page.locator('.maplibregl-canvas').boundingBox()
  expect(canvas?.height ?? 0).toBeGreaterThan(700)

  const styleSelect = page.getByRole('combobox', { name: 'Estilo del mapa' })
  await expect(styleSelect).toHaveValue('mercedes')

  await styleSelect.selectOption('dark')
  await expect(styleSelect).toHaveValue('dark')
  await expect
    .poll(async () =>
      page.evaluate(() => JSON.parse(localStorage.getItem('nortia.map.preferences') ?? '{}').mapStyle),
    )
    .toBe('dark')

  await styleSelect.selectOption('satellite')
  await expect(
    page.getByRole('link', { name: 'Sentinel-2 cloudless · EOX' }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Ver en 3D' }).click()
  await expect(page.getByRole('button', { name: 'Volver a 2D' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Volver a 2D' })).toBeVisible()
  await expect(styleSelect).toHaveValue('satellite')

  await page.mouse.click(200, 560)
  await expect(page.getByText('Punto seleccionado')).toBeVisible()
  await page.getByRole('button', { name: 'Cerrar punto' }).click()
  await expect(page.getByText('Punto seleccionado')).toBeHidden()

  await page.getByRole('button', { name: 'Créditos' }).click()
  const credits = page.getByRole('dialog')
  await expect(credits.getByRole('heading', { name: 'Créditos' })).toBeVisible()
  for (const name of [
    'Datos del mapa: OpenStreetMap',
    'Lugares: Overpass API (OpenStreetMap)',
    /OpenFreeMap/,
    /Sentinel-2/,
    /AWS Terrain/,
    /Valhalla/,
    /Nominatim/,
    /Wikipedia/,
    /Piper/,
  ]) {
    await expect(credits.getByRole('link', { name })).toBeVisible()
  }
  await credits.getByRole('button', { name: 'Volver al mapa' }).click()
  await expect(credits).toBeHidden()

  await page.getByRole('button', { name: 'Volver al norte' }).click()
  await page.getByRole('button', { name: 'Acercar el mapa' }).click()
  await page.getByRole('button', { name: 'Alejar el mapa' }).click()
})

test('mapa: Ajustes guarda estilo, relieve y 3D en la cuenta', async ({ page }) => {
  test.setTimeout(120_000)
  const email = `map-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)

    await page.addInitScript(() => {
      localStorage.setItem('nortia.locale', 'es')
      localStorage.removeItem('nortia.map.preferences')
    })

    await page.goto('/login')
    await page.getByLabel('Correo electrónico').fill(email)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })

    await page.goto('/settings/map')
    await expect(page.getByRole('heading', { level: 1, name: 'Mapa' })).toBeVisible()

    await page.getByRole('button', { name: /Noche/ }).click()
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Guardar preferencias' }).click()
    await expect(
      page.getByText('Listo. Tus preferencias del mapa quedaron guardadas.'),
    ).toBeVisible()

    const env = readEnv()
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY
    const headers = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    }

    const settings = await (
      await fetch(
        `${env.SUPABASE_URL}/rest/v1/user_settings?select=map_style,map_hillshade,map_3d&user_id=eq.${userId}`,
        { headers },
      )
    ).json()

    expect(settings[0]).toMatchObject({
      map_style: 'dark',
      map_hillshade: true,
      map_3d: false,
    })

    await page.goto('/map')
    const styleSelect = page.getByRole('combobox', { name: 'Estilo del mapa' })
    await expect(styleSelect).toHaveValue('dark')

    await page.getByRole('button', { name: 'Ver en 3D' }).click()
    await expect(page.getByRole('button', { name: 'Volver a 2D' })).toBeVisible()

    await expect
      .poll(async () => {
        const rows = await (
          await fetch(
            `${env.SUPABASE_URL}/rest/v1/user_settings?select=map_3d&user_id=eq.${userId}`,
            { headers },
          )
        ).json()
        return rows[0]?.map_3d
      })
      .toBe(true)
  } finally {
    if (userId) await deleteUser(userId)
    await clearMailFor(email)
  }
})
