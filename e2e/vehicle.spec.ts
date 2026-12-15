import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import {
  createConfirmedUser,
  deleteUser,
  setVehicleProfile,
} from './helpers'

const PASSWORD = 'Nortia-local-2026'

const CAR_SHAPE =
  "ypp`m@lv}kqEaEuEmMaNsGoGsg@ty@lOvLrQtMhPjNqUf_@cQhYaUf_@iQfZqTv]_S`[eSf]eTr\\_Sd\\gRn[sTx]cSf]kO~UuXdc@mf@bz@oh@nz@cg@by@wh@b{@}Tt_@sQdY{g@dz@qu@aj@{t@mk@ww@}l@ub@y^{O{N}e@y_Ael@__Amr@kr@cY}VgEiEwCyBiCmByBoAwBcAeCcAq^aL}_@yL_QwFyFkBuV}Had@{N_y@sW}k@kSgUiIeM{EmAo@oAu@u@k@m@c@oC}CmQcUkH_KmFeIgDwF}CaGuFgLkAiC_BmDaEyJcKwVmCeGcOo\\aM{XO[qOuZ}FoKgS_]fc@ur@jWwa@p@eA|Uw_@hAgBxg@cy@fh@}y@|^ml@"

const WALK_SHAPE =
  "ypp`m@lv}kqEaEuEmMaNsGoGsIgIoToQ_VwRgXuSuZiU{Z_VsXcTe[}U{[uUut@{j@g^mXiTsOox@om@sw@gm@yY}To\\wVup@}f@yu@ok@gs@aj@gu@}k@ch@xw@u\\uX}t@mm@iu@cj@qh@fz@gh@xy@yh@tz@yg@by@kh@|y@mh@`z@eh@vy@kHjL"

const center = { lat: 24.1426, lng: -110.3128 }
const malecon = { lat: 24.162, lng: -110.309 }

const locations = [
  { lat: center.lat, lon: center.lng },
  { lat: malecon.lat, lon: malecon.lng },
]

const truckRestrictedTrip = {
  locations,
  legs: [
    {
      shape: CAR_SHAPE,
      summary: { length: 6.8, time: 900 },
    },
  ],
  summary: { length: 6.8, time: 900 },
}

const truckDefaultTrip = {
  locations,
  legs: [
    {
      shape: CAR_SHAPE,
      summary: { length: 4.5, time: 300 },
    },
  ],
  summary: { length: 4.5, time: 300 },
}

const ebikeTrip = {
  locations,
  legs: [
    {
      shape: WALK_SHAPE,
      summary: { length: 2.938, time: 2088.298 },
    },
  ],
  summary: { length: 2.938, time: 2088.298 },
}

type RouteRequest = Record<string, unknown>

function nominatimResult(id: number, lat: number, lng: number, name: string) {
  return {
    place_id: id,
    lat: String(lat),
    lon: String(lng),
    name,
    display_name: `${name}, La Paz, Baja California Sur, México`,
    type: 'road',
    address: {
      city: 'La Paz',
      state: 'Baja California Sur',
      country: 'México',
    },
  }
}

async function mockNominatim(page: Page) {
  await page.route(
    'https://nominatim.openstreetmap.org/search**',
    async (route) => {
      const query = (
        new URL(route.request().url()).searchParams.get('q') ?? ''
      ).toLowerCase()

      const result = query.includes('malec')
        ? nominatimResult(2, malecon.lat, malecon.lng, 'Malecón')
        : nominatimResult(1, center.lat, center.lng, 'La Paz')

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([result]),
      })
    },
  )
}

async function mockRouting(page: Page): Promise<RouteRequest[]> {
  await mockNominatim(page)
  const requests: RouteRequest[] = []

  await page.route('**/valhalla/route**', async (route) => {
    const body = JSON.parse(
      route.request().postData() ?? '{}',
    ) as RouteRequest
    requests.push(body)

    const truck = (
      body.costing_options as
        | { truck?: { height?: number } }
        | undefined
    )?.truck

    const trip =
      body.costing === 'truck'
        ? truck?.height !== undefined && truck.height >= 4
          ? truckRestrictedTrip
          : truckDefaultTrip
        : ebikeTrip

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ trip }),
    })
  })

  return requests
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

async function planTruckRoute(page: Page) {
  await page.goto('/map')
  await page.getByRole('button', { name: 'Ruta' }).click()

  const dialog = page.getByRole('dialog', { name: 'Planifica tu ruta' })
  const origin = dialog.getByRole('combobox', { name: 'Buscar Origen' })
  await origin.fill('La Paz')
  await dialog.getByRole('option', { name: /La Paz/ }).click()

  const destination = dialog.getByRole('combobox', {
    name: 'Buscar Destino',
  })
  await destination.fill('Malecón')
  await dialog.getByRole('option', { name: /Malecón/ }).click()

  await dialog.getByRole('button', { name: 'Camión' }).click()
  await expect(
    dialog.getByText('Usa el perfil guardado en Ajustes · Vehículo.'),
  ).toBeVisible()
  await dialog.getByRole('button', { name: 'Calcular ruta' }).click()

  return dialog
}

test('vehículo: guarda el camión y la altura cambia la ruta', async ({
  page,
}) => {
  test.setTimeout(180_000)
  const stamp = Date.now()
  const email = `vehicle-truck-${stamp}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    const requests = await mockRouting(page)
    await login(page, email)

    await page.goto('/settings/vehicle')
    await expect(
      page.getByRole('heading', { name: 'Ajustes · Vehículo' }),
    ).toBeVisible()

    await page.getByLabel('Altura (m)').fill('4.2')
    await page.getByLabel('Peso (t)').fill('12')
    await page.getByLabel('Ancho (m)').fill('2.4')
    await page.getByLabel('Largo (m)').fill('8')
    await page.getByRole('button', { name: 'Guardar perfil' }).click()
    await expect(
      page.getByText('Listo. Tu perfil de vehículo quedó guardado.'),
    ).toBeVisible()

    let dialog = await planTruckRoute(page)
    const summary = dialog.locator('#route-summary-panel')
    await expect(summary.getByText('15 min')).toBeVisible()
    await expect(summary.getByText('6.8 km')).toBeVisible()
    await expect(
      dialog.getByText('Usa el perfil guardado en Ajustes · Vehículo.'),
    ).toBeVisible()

    const tallRequest = requests.at(-1)
    const tallCosting = tallRequest?.costing_options as
      | {
          truck?: {
            height?: number
            weight?: number
            width?: number
            length?: number
          }
        }
      | undefined

    expect(tallRequest?.costing).toBe('truck')
    expect(tallCosting?.truck).toMatchObject({
      height: 4.2,
      weight: 12,
      width: 2.4,
      length: 8,
    })
    expect(tallRequest?.date_time).toMatchObject({ type: 1 })
    expect(
      (tallRequest?.date_time as { value?: string } | undefined)?.value,
    ).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)

    await setVehicleProfile(userId, {
      truck: {
        heightM: 2,
        weightT: 12,
        widthM: 2.4,
        lengthM: 8,
      },
    })
    await page.reload()

    dialog = await planTruckRoute(page)
    const shortSummary = dialog.locator('#route-summary-panel')
    await expect(shortSummary.getByText('5 min')).toBeVisible()
    await expect(shortSummary.getByText('4.5 km')).toBeVisible()

    const shortRequest = requests.at(-1)
    const shortCosting = shortRequest?.costing_options as
      | { truck?: { height?: number } }
      | undefined
    expect(shortCosting?.truck?.height).toBe(2)
  } finally {
    if (userId) await deleteUser(userId)
  }
})

test('vehículo: el ebici sin autonomía invita a configurarla', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await mockRouting(page)
  await page.addInitScript(() =>
    localStorage.setItem('nortia.locale', 'es'),
  )

  await page.goto('/map')
  await page.getByRole('button', { name: 'Ruta' }).click()

  const dialog = page.getByRole('dialog', { name: 'Planifica tu ruta' })
  await dialog
    .getByRole('combobox', { name: 'Buscar Origen' })
    .fill('La Paz')
  await dialog.getByRole('option', { name: /La Paz/ }).click()
  await dialog
    .getByRole('combobox', { name: 'Buscar Destino' })
    .fill('Malecón')
  await dialog.getByRole('option', { name: /Malecón/ }).click()
  await dialog.getByRole('button', { name: 'Ebici' }).click()
  await dialog.getByRole('button', { name: 'Calcular ruta' }).click()

  await expect(
    dialog.getByText(
      'Configura la autonomía de tu ebici para comprobar si llegas.',
    ),
  ).toBeVisible()
  const configure = dialog.getByRole('link', {
    name: 'Configurar autonomía',
  })
  await expect(configure).toHaveAttribute(
    'href',
    '/settings/vehicle?mode=ebike',
  )
  await expect(
    dialog.getByRole('button', { name: 'Iniciar navegación' }),
  ).toBeEnabled()
})

test('vehículo: el ebici avisa si la ruta supera la autonomía', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const stamp = Date.now()
  const email = `vehicle-ebike-${stamp}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    const requests = await mockRouting(page)
    await login(page, email)

    await page.goto('/settings/vehicle')
    await expect(page.getByLabel('Altura (m)')).toBeVisible()
    await page.getByRole('button', { name: 'Auto' }).click()
    await expect(page.getByLabel('Altura (m)')).toHaveCount(0)
    await expect(page.getByText('Sin configuración adicional')).toBeVisible()
    await page.getByRole('button', { name: 'Ebici' }).click()
    await page.getByLabel('Autonomía (km)').fill('2')
    await page.getByRole('button', { name: 'Guardar perfil' }).click()
    await expect(
      page.getByText('Listo. Tu perfil de vehículo quedó guardado.'),
    ).toBeVisible()

    await page.goto('/map')
    await page.getByRole('button', { name: 'Ruta' }).click()

    const dialog = page.getByRole('dialog', { name: 'Planifica tu ruta' })
    await dialog
      .getByRole('combobox', { name: 'Buscar Origen' })
      .fill('La Paz')
    await dialog.getByRole('option', { name: /La Paz/ }).click()
    await dialog
      .getByRole('combobox', { name: 'Buscar Destino' })
      .fill('Malecón')
    await dialog.getByRole('option', { name: /Malecón/ }).click()
    await dialog.getByRole('button', { name: 'Ebici' }).click()
    await dialog.getByRole('button', { name: 'Calcular ruta' }).click()

    await expect(
      dialog.getByText(
        'La ruta supera la autonomía (2 km). Puedes continuar.',
      ),
    ).toBeVisible()

    const start = dialog.getByRole('button', { name: 'Iniciar navegación' })
    await expect(start).toBeEnabled()

    const lastRequest = requests.at(-1)
    const costing = lastRequest?.costing_options as
      | { bicycle?: { use_hills?: number } }
      | undefined
    expect(lastRequest?.costing).toBe('bicycle')
    expect(costing?.bicycle?.use_hills).toBe(0)

    await start.click()
    await expect(page).toHaveURL(/\/navigate$/)
  } finally {
    if (userId) await deleteUser(userId)
  }
})
