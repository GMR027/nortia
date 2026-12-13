import { copyFileSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import {
  createConfirmedUser,
  deleteUser,
  readEnv,
} from './helpers'

const PASSWORD = 'Nortia-local-2026'
const GPX_ROUTE = resolve(process.cwd(), 'e2e/assets/gpx-route.gpx')
const GPX_NO_TRK = resolve(process.cwd(), 'e2e/assets/gpx-no-trk.gpx')

type TrackRow = {
  id: string
  name: string
  mode: string
  distance_m: number
  ascent_m: number
  duration_s: number
  elevation_profile: Array<{
    lng: number
    lat: number
    ele: number | null
    d: number
    t?: string | null
  }>
}

async function login(page: Page, email: string) {
  await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
  await page.goto('/login')
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })
}

async function getTrackRows(userId: string): Promise<TrackRow[]> {
  const env = readEnv()
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY
  const response = await fetch(
    `${env.SUPABASE_URL}/rest/v1/tracks?select=id,name,mode,distance_m,ascent_m,duration_s,elevation_profile&user_id=eq.${userId}&order=created_at.asc`,
    {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
    },
  )

  if (!response.ok) return []
  return (await response.json()) as TrackRow[]
}

test('GPX: importar, exportar y volver a importar el mismo track', async ({
  page,
}) => {
  test.setTimeout(180_000)
  const email = `gpx-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await login(page, email)

    await page.goto('/tracks/import')
    await expect(
      page.getByRole('heading', { name: 'Importar GPX' }),
    ).toBeVisible()

    await page.getByLabel('Archivo GPX').setInputFiles(GPX_ROUTE)
    await expect(page.getByText('Resumen del GPX')).toBeVisible()
    await expect(page.getByLabel('Nombre')).toHaveValue('Ruta GPX de prueba')
    await expect(page.getByTestId('gpx-point-count')).toHaveText('4')

    await page.getByRole('button', { name: 'Importar recorrido' }).click()
    await expect(
      page.getByRole('heading', { name: 'Recorrido importado' }),
    ).toBeVisible()
    await page.getByRole('link', { name: 'Ver recorrido' }).click()

    await expect(page.getByTestId('track-detail')).toBeVisible()
    await expect(page.getByTestId('track-polyline')).toBeVisible()
    await expect(page.getByTestId('elevation-chart')).toBeVisible({
      timeout: 10_000,
    })

    await expect
      .poll(async () => (await getTrackRows(userId!)).length, {
        timeout: 30_000,
      })
      .toBe(1)

    const original = (await getTrackRows(userId))[0]
    expect(original.elevation_profile).toHaveLength(4)
    expect(original.ascent_m).toBe(12)
    expect(original.duration_s).toBe(180)

    const downloadPromise = page.waitForEvent('download')
    await page.getByTestId('export-gpx').click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toBe('Ruta GPX de prueba.gpx')
    const downloadedPath = await download.path()
    expect(downloadedPath).toBeTruthy()
    const exported = readFileSync(downloadedPath!, 'utf8')
    expect(exported).toContain('<trk>')
    expect(exported).toContain('<trkpt')
    expect(exported).toContain('<ele>100</ele>')
    expect(exported).toContain('<time>')
    expect(exported).toContain('<type>walking</type>')

    const roundTripPath = `/tmp/opencode/gpx-roundtrip-${Date.now()}.gpx`
    copyFileSync(downloadedPath!, roundTripPath)

    await page.goto('/tracks/import')
    await page.getByLabel('Archivo GPX').setInputFiles(roundTripPath)
    await expect(page.getByText('Resumen del GPX')).toBeVisible()
    await page.getByRole('button', { name: 'Importar recorrido' }).click()
    await expect(
      page.getByRole('heading', { name: 'Recorrido importado' }),
    ).toBeVisible()
    await page.getByRole('link', { name: 'Ver recorrido' }).click()
    await expect(page.getByTestId('track-detail')).toBeVisible()

    await expect
      .poll(async () => (await getTrackRows(userId!)).length, {
        timeout: 30_000,
      })
      .toBe(2)

    const rows = await getTrackRows(userId)
    const [first, second] = rows
    expect(second.name).toBe(first.name)
    expect(second.mode).toBe(first.mode)
    expect(second.distance_m).toBeCloseTo(first.distance_m, 0)
    expect(second.ascent_m).toBeCloseTo(first.ascent_m, 5)
    expect(second.duration_s).toBe(first.duration_s)
    expect(second.elevation_profile).toHaveLength(
      first.elevation_profile.length,
    )

    for (let index = 0; index < first.elevation_profile.length; index += 1) {
      expect(second.elevation_profile[index]).toMatchObject({
        lng: first.elevation_profile[index].lng,
        lat: first.elevation_profile[index].lat,
        ele: first.elevation_profile[index].ele,
        d: first.elevation_profile[index].d,
        t: first.elevation_profile[index].t,
      })
    }

    await page.goto('/tracks/import')
    await page.getByLabel('Archivo GPX').setInputFiles(GPX_NO_TRK)
    await expect(
      page.getByText('El archivo no contiene ningún track.'),
    ).toBeVisible()

    await page.getByLabel('Archivo GPX').setInputFiles({
      name: 'nota.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('no es un gpx'),
    })
    await expect(
      page.getByText('Elige un archivo con extensión .gpx.'),
    ).toBeVisible()

    expect(await getTrackRows(userId)).toHaveLength(2)
  } finally {
    if (userId) await deleteUser(userId)
  }
})
