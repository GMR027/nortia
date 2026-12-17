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
  ).toHaveCount(0)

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
  await expect(styleSelect).toHaveValue('satellite')
  await expect(
    page.getByRole('link', { name: 'Sentinel-2 cloudless · EOX' }),
  ).toHaveCount(0)

  await page.getByRole('button', { name: 'Ver en 3D' }).click()
  await expect(page.getByRole('button', { name: 'Volver a 2D' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Volver a 2D' })).toBeVisible()
  await expect(styleSelect).toHaveValue('satellite')
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const map = (
            window as unknown as {
              __nortiaMap?: { getTerrain: () => unknown }
            }
          ).__nortiaMap
          return map ? map.getTerrain() === null : null
        }),
      { timeout: 20_000 },
    )
    .toBe(true)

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

test('mapa: Ajustes guarda estilo, tamaño de marcadores, relieve y 3D en la cuenta', async ({ page }) => {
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
    await page
      .getByRole('slider', { name: 'Tamaño de marcadores' })
      .fill('1.5')
    await expect(
      page.getByRole('img', { name: 'Vista previa de marcadores al 1.5×' }),
    ).toBeVisible()
    await page.getByRole('checkbox', { name: /Relieve/ }).check()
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
        `${env.SUPABASE_URL}/rest/v1/user_settings?select=map_style,map_hillshade,map_3d,map_3d_immersive,map_marker_size&user_id=eq.${userId}`,
        { headers },
      )
    ).json()

    expect(settings[0]).toMatchObject({
      map_style: 'dark',
      map_hillshade: true,
      map_3d: false,
      map_3d_immersive: false,
    })
    expect(Number(settings[0].map_marker_size)).toBe(1.5)

    await page.goto('/map')
    const styleSelect = page.getByRole('combobox', { name: 'Estilo del mapa' })
    await expect(styleSelect).toHaveValue('dark')

    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const map = (
              window as unknown as {
                __nortiaMap?: {
                  getLayer: (id: string) => unknown
                  getLayoutProperty: (id: string, property: string) => unknown
                }
              }
            ).__nortiaMap
            if (!map || !map.getLayer('nortia-saved-place-markers')) {
              return null
            }
            return map.getLayoutProperty(
              'nortia-saved-place-markers',
              'icon-size',
            ) as number
          }),
        { timeout: 20_000 },
      )
      .toBeCloseTo(0.75)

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

    await page.goto('/settings/map')
    await expect(
      page.getByRole('slider', { name: 'Tamaño de marcadores' }),
    ).toHaveValue('1.5')
  } finally {
    if (userId) await deleteUser(userId)
    await clearMailFor(email)
  }
})

test('mapa: el 3D inmersivo solo se habilita en equipos compatibles y se guarda', async ({
  page,
}) => {
  test.setTimeout(180_000)
  const email = `map-immersive-${Date.now()}@nortia.local`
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

    // Con modo rápido el interruptor queda bloqueado y explica el motivo.
    await page.goto('/settings/performance')
    await page.getByRole('button', { name: /Modo rápido/ }).click()
    await expect(
      page.getByText('Listo. El modo de rendimiento quedó guardado.'),
    ).toBeVisible()

    await page.goto('/settings/map')
    const immersiveCheckbox = page.getByRole('checkbox', {
      name: /Activar mapa 3D inmersivo/,
    })
    await expect(immersiveCheckbox).toBeDisabled()
    await expect(
      page.getByText(/No disponible en este equipo por rendimiento/),
    ).toBeVisible()

    // Con «Más detalle» el equipo declara perfil alto y ya se puede activar.
    await page.goto('/settings/performance')
    await page.getByRole('button', { name: /Más detalle/ }).click()
    await expect(
      page.getByText('Listo. El modo de rendimiento quedó guardado.'),
    ).toBeVisible()

    await page.goto('/settings/map')
    await expect(immersiveCheckbox).toBeEnabled()
    await immersiveCheckbox.check()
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
        `${env.SUPABASE_URL}/rest/v1/user_settings?select=map_3d,map_3d_immersive&user_id=eq.${userId}`,
        { headers },
      )
    ).json()

    expect(settings[0]).toMatchObject({
      map_3d: true,
      map_3d_immersive: true,
    })

    await page.goto('/map')
    const mapView = page.getByTestId('map-view')
    await expect(mapView).toHaveAttribute('data-immersive-3d', 'true')

    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const map = (
              window as unknown as {
                __nortiaMap?: { getPitch: () => number }
              }
            ).__nortiaMap
            return map ? Math.round(map.getPitch()) : null
          }),
        { timeout: 20_000 },
      )
      .toBe(58)
  } finally {
    if (userId) await deleteUser(userId)
    await clearMailFor(email)
  }
})
