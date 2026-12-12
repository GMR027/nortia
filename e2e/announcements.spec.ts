import { expect, test, type Page } from '@playwright/test'
import {
  createConfirmedUser,
  deleteUser,
  readEnv,
} from './helpers'

const PASSWORD = 'Nortia-local-2026'

test.describe.configure({ mode: 'serial' })

function serviceConfig() {
  const env = readEnv()
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY
  return {
    baseUrl: env.SUPABASE_URL,
    key,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
  }
}

async function login(page: Page, email: string) {
  await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
  await page.goto('/login')
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })
}

type NoticeRow = {
  id: string
  title_es: string
  title_en: string
  body_es: string
  body_en: string
  severity: 'info' | 'warning' | 'critical'
  link_url: string | null
  starts_at: string
  ends_at: string | null
  is_active: boolean
  created_at: string
}

async function insertNotice(
  overrides: Partial<NoticeRow> = {},
): Promise<NoticeRow> {
  const { baseUrl, headers } = serviceConfig()
  const response = await fetch(`${baseUrl}/rest/v1/notices?select=*`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'return=representation' },
    body: JSON.stringify({
      title_es: 'Aviso de prueba',
      title_en: 'Test notice',
      body_es: 'Cuerpo del aviso.',
      body_en: 'Notice body.',
      severity: 'info',
      starts_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      is_active: true,
      ...overrides,
    }),
  })
  if (!response.ok) {
    throw new Error(`No pude crear el aviso: ${response.status}`)
  }
  const rows = (await response.json()) as NoticeRow[]
  return rows[0]
}

async function getAnnouncementRead(userId: string, announcementId: string) {
  const { baseUrl, headers } = serviceConfig()
  const response = await fetch(
    `${baseUrl}/rest/v1/announcement_reads?select=read_at,dismissed_at&user_id=eq.${userId}&announcement_id=eq.${announcementId}`,
    { headers },
  )
  const rows = (await response.json()) as Array<{
    read_at: string | null
    dismissed_at: string | null
  }>
  return rows[0] ?? null
}

async function insertVersion() {
  const { baseUrl, headers } = serviceConfig()
  const version = `9.9.9-test-${Date.now()}`
  const response = await fetch(`${baseUrl}/rest/v1/app_versions?select=*`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'return=representation' },
    body: JSON.stringify({
      version,
      notes_es: 'Notas de prueba.',
      notes_en: 'Test notes.',
      changelog_md: '## Cambios de prueba\n\n- Mapa más rápido.\n- Nuevo aviso.',
      changelog_md_en: '## Test changes\n\n- Faster map.\n- New notice.',
      is_stable: false,
      released_at: new Date().toISOString(),
    }),
  })
  if (!response.ok) {
    throw new Error(`No pude crear la versión: ${response.status}`)
  }
  const rows = (await response.json()) as Array<{
    id: string
    version: string
    released_at: string
    changelog_md: string
    changelog_md_en: string
    notes_es: string
    notes_en: string
  }>
  return rows[0]
}

async function getSeenVersion(userId: string, versionId: string) {
  const { baseUrl, headers } = serviceConfig()
  const response = await fetch(
    `${baseUrl}/rest/v1/user_version_seen?select=seen_at&user_id=eq.${userId}&version_id=eq.${versionId}`,
    { headers },
  )
  const rows = (await response.json()) as Array<{ seen_at: string }>
  return rows[0] ?? null
}

async function deleteNotice(noticeId: string) {
  const { baseUrl, headers } = serviceConfig()
  await fetch(`${baseUrl}/rest/v1/notices?id=eq.${noticeId}`, {
    method: 'DELETE',
    headers: { ...headers, Prefer: 'return=minimal' },
  })
}

async function deleteVersion(versionId: string) {
  const { baseUrl, headers } = serviceConfig()
  await fetch(`${baseUrl}/rest/v1/app_versions?id=eq.${versionId}`, {
    method: 'DELETE',
    headers: { ...headers, Prefer: 'return=minimal' },
  })
}

test('avisos: banner, severidad, ver más y descartar', async ({ page }) => {
  test.setTimeout(120_000)
  const email = `announcements-banner-${Date.now()}@nortia.local`
  const userId = await createConfirmedUser(email, PASSWORD)
  const critical = await insertNotice({
    title_es: 'Aviso crítico de prueba',
    title_en: 'Critical test notice',
    body_es: 'Esto es importante para el mapa.',
    body_en: 'This matters for the map.',
    severity: 'critical',
  })
  const info = await insertNotice({
    title_es: 'Aviso informativo de prueba',
    title_en: 'Informational test notice',
    body_es: 'Esto es solo información.',
    body_en: 'This is just information.',
    severity: 'info',
  })

  const past = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const mockNotices = [critical, info].map((notice) => ({
    ...notice,
    is_active: true,
    starts_at: past,
    ends_at: null,
  }))

  let activeRequests = 0
  await page.route('**/rest/v1/notices?**', async (route) => {
    const url = decodeURIComponent(route.request().url())
    if (!url.includes('is_active=eq.true')) {
      await route.fulfill({ json: mockNotices })
      return
    }
    activeRequests += 1
    await route.fulfill({ json: activeRequests === 1 ? [] : mockNotices })
  })

  try {
    await login(page, email)
    await page.goto('/map')

    await expect(page.getByText('Aviso crítico de prueba')).toBeVisible({
      timeout: 25_000,
    })
    await expect(page.getByText('Aviso informativo de prueba')).toHaveCount(0)
    await expect(page.getByText('Crítico', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Ver más' }).click()
    await expect(page).toHaveURL(new RegExp(`/announcements#${critical.id}`))
    await expect(
      page.getByRole('heading', { name: 'Avisos', exact: true }),
    ).toBeVisible()
    await expect(page.getByText('Aviso crítico de prueba')).toBeVisible()

    await expect
      .poll(async () => (await getAnnouncementRead(userId, critical.id))?.read_at, {
        timeout: 15_000,
      })
      .not.toBeNull()

    await page.goto('/map')
    await expect(page.getByText('Aviso crítico de prueba')).toBeVisible({
      timeout: 15_000,
    })
    await page.getByRole('button', { name: 'Descartar' }).click()
    await expect(page.getByText('Aviso informativo de prueba')).toBeVisible({
      timeout: 15_000,
    })
    await expect
      .poll(
        async () => (await getAnnouncementRead(userId, critical.id))?.dismissed_at,
        { timeout: 15_000 },
      )
      .not.toBeNull()

    await page.getByRole('button', { name: 'Descartar' }).click()
    await expect(page.getByText('Aviso informativo de prueba')).toHaveCount(0, {
      timeout: 15_000,
    })
    await expect
      .poll(
        async () => (await getAnnouncementRead(userId, info.id))?.dismissed_at,
        { timeout: 15_000 },
      )
      .not.toBeNull()
  } finally {
    await deleteNotice(critical.id)
    await deleteNotice(info.id)
    await deleteUser(userId)
  }
})

test('novedades: markdown y versión vista', async ({ page }) => {
  test.setTimeout(120_000)
  const email = `announcements-version-${Date.now()}@nortia.local`
  const userId = await createConfirmedUser(email, PASSWORD)
  const version = await insertVersion()

  await page.route('**/rest/v1/app_versions?**', async (route) => {
    await route.fulfill({ json: [version] })
  })

  try {
    await login(page, email)
    await page.goto('/whats-new')

    await expect(
      page.getByRole('heading', { name: 'Novedades', exact: true }),
    ).toBeVisible()
    await expect(page.getByText(`v${version.version}`)).toBeVisible()
    await expect(
      page.getByRole('heading', { name: 'Cambios de prueba' }),
    ).toBeVisible()
    await expect(page.getByText('Mapa más rápido.')).toBeVisible()

    await expect
      .poll(async () => (await getSeenVersion(userId, version.id))?.seen_at, {
        timeout: 15_000,
      })
      .not.toBeNull()
    await expect(page.getByText('Visto')).toBeVisible({ timeout: 15_000 })
  } finally {
    await deleteVersion(version.id)
    await deleteUser(userId)
  }
})

test('versión: el modal mínimo bloquea y no se cierra', async ({ page }) => {
  test.setTimeout(60_000)

  await page.route('**/rest/v1/global_settings?**', async (route) => {
    await route.fulfill({
      json: [
        { key: 'current_version', value: '9.9.9' },
        { key: 'min_supported_version', value: '9.9.9' },
      ],
    })
  })

  await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
  await page.goto('/map')

  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toBeVisible({ timeout: 20_000 })
  await expect(
    dialog.getByRole('heading', { name: 'Actualiza Nortia' }),
  ).toBeVisible()
  await expect(
    dialog.getByRole('button', { name: 'Actualizar ahora' }),
  ).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  await page.mouse.click(10, 10)
  await expect(dialog).toBeVisible()
})
