import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import {
  createConfirmedUser,
  deleteUser,
  promoteAdmin,
  readEnv,
} from './helpers'

const PASSWORD = 'Nortia-local-2026'
const ADMIN_URL = 'http://localhost:5174'
const WEB_URL = 'http://localhost:5173'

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

async function serviceJson<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const { baseUrl, headers } = serviceConfig()
  const response = await fetch(`${baseUrl}/rest/v1/${path}`, {
    ...init,
    headers: { ...headers, ...(init.headers ?? {}) },
  })
  const text = await response.text()
  if (!response.ok) {
    throw new Error(`Servicio ${path}: ${response.status} ${text}`)
  }
  return (text ? JSON.parse(text) : null) as T
}

async function serviceDelete(path: string) {
  await serviceJson(path, {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' },
  })
}

async function safeServiceDelete(path: string) {
  try {
    await serviceDelete(path)
  } catch (error) {
    console.warn('Limpieza E2E:', path, error)
  }
}

async function serviceInsert<T>(
  table: string,
  body: Record<string, unknown>,
): Promise<T> {
  const rows = await serviceJson<T[]>(`${table}?select=*`, {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(body),
  })
  return rows[0]
}

async function insertAcceptance(userId: string, documentId: string) {
  await serviceJson('legal_acceptances?on_conflict=user_id,document_id', {
    method: 'POST',
    headers: {
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({
      user_id: userId,
      document_id: documentId,
      ip_hash: 'a'.repeat(64),
      user_agent: 'e2e-admin-content',
    }),
  })
}

async function seedTerms(): Promise<{ id: string; is_active: boolean }> {
  const rows = await serviceJson<Array<{ id: string; is_active: boolean }>>(
    'legal_documents?type=eq.terms&is_active=eq.true&select=id,is_active&limit=1',
  )
  if (!rows[0]) throw new Error('No hay términos activos')
  return rows[0]
}

async function loginAdmin(page: Page, email: string) {
  await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
  await page.goto(`${ADMIN_URL}/login`)
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/\/overview$/, { timeout: 30_000 })
}

async function loginWeb(page: Page, email: string) {
  await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
  await page.goto(`${WEB_URL}/login`)
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })
}

async function passwordGrant(email: string) {
  const env = readEnv()
  const key = env.SUPABASE_ANON_KEY || env.ANON_KEY
  const response = await fetch(
    `${env.SUPABASE_URL}/auth/v1/token?grant_type=password`,
    {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password: PASSWORD }),
    },
  )
  return response.ok
}

test('contenido: legal con re-aceptación, aviso, categoría, región y publicar versión', async ({
  page,
}) => {
  test.setTimeout(240_000)
  const stamp = Date.now()
  const adminEmail = `admin-content-${stamp}@nortia.local`
  const userEmail = `admin-content-user-${stamp}@nortia.local`
  const legalVersion = `1.1-${stamp}`
  const appVersion = `9.9.9-content-${stamp}`
  const noticeTitle = `Aviso E2E ${stamp}`
  const categorySlug = `e2e-cat-${stamp}`
  const regionSlug = `e2e-region-${stamp}`
  let adminId: string | null = null
  let userId: string | null = null
  let createdLegalId: string | null = null
  let createdVersionId: string | null = null
  let terms: { id: string; is_active: boolean } | null = null
  let previousCurrentVersion = '0.1.0'

  try {
    adminId = await createConfirmedUser(adminEmail, PASSWORD)
    userId = await createConfirmedUser(userEmail, PASSWORD)
    await promoteAdmin(adminId, 'super_admin')
    terms = await seedTerms()
    const currentSettings = await serviceJson<Array<{ value: string }>>(
      'global_settings?key=eq.current_version&select=value',
    )
    previousCurrentVersion = currentSettings[0]?.value ?? '0.1.0'
    await insertAcceptance(userId, terms.id)
    await loginAdmin(page, adminEmail)

    await page.getByRole('link', { name: 'Contenido', exact: true }).click()
    await page.getByRole('button', { name: 'Nuevo documento' }).click()
    const legalDialog = page.getByRole('dialog')
    await legalDialog
      .getByRole('textbox', { name: 'Versión', exact: true })
      .fill(legalVersion)
    await legalDialog
      .getByLabel('Título en español')
      .fill('Términos E2E')
    await legalDialog.getByLabel('Título en inglés').fill('E2E terms')
    await legalDialog
      .getByLabel('Contenido en español')
      .fill('# Términos E2E\n\nAcepta esta versión.')
    await legalDialog
      .getByLabel('Contenido en inglés')
      .fill('# E2E terms\n\nAccept this version.')
    await legalDialog
      .getByRole('tab', { name: 'Vista previa' })
      .first()
      .click()
    await expect(
      legalDialog.getByRole('heading', { name: 'Términos E2E' }),
    ).toBeVisible()
    await legalDialog.getByRole('button', { name: 'Guardar' }).click()
    await expect(
      page.getByRole('row', { name: new RegExp(legalVersion) }),
    ).toBeVisible({ timeout: 20_000 })

    const createdLegal = await serviceJson<Array<{ id: string }>>(
      `legal_documents?version=eq.${encodeURIComponent(legalVersion)}&select=id`,
    )
    createdLegalId = createdLegal[0]?.id ?? null

    const userPage = await page.context().newPage()
    await loginWeb(userPage, userEmail)
    await expect(userPage.getByRole('alertdialog')).toBeVisible({
      timeout: 20_000,
    })
    await expect(
      userPage.getByRole('heading', { name: 'Revisa los documentos legales' }),
    ).toBeVisible()
    await userPage.close()

    if (createdLegalId) {
      await safeServiceDelete(`legal_acceptances?document_id=eq.${createdLegalId}`)
      await safeServiceDelete(`legal_documents?id=eq.${createdLegalId}`)
      createdLegalId = null
    }
    if (terms?.id) {
      await serviceJson(`legal_documents?id=eq.${terms.id}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ is_active: true }),
      })
    }

    await page.getByRole('tab', { name: 'Versiones' }).click()
    await page.getByRole('button', { name: 'Nueva versión' }).click()
    const versionDialog = page.getByRole('dialog')
    await versionDialog
      .getByRole('textbox', { name: 'Versión', exact: true })
      .fill(appVersion)
    await versionDialog
      .getByLabel('Changelog en español')
      .fill('## Novedades E2E\n\n- Publicación desde el panel.')
    await versionDialog
      .getByLabel('Changelog en inglés')
      .fill('## E2E updates\n\n- Published from the panel.')
    await versionDialog.getByRole('button', { name: 'Guardar' }).click()

    const versionRow = page.getByRole('row', {
      name: new RegExp(appVersion),
    })
    await expect(versionRow).toBeVisible({ timeout: 20_000 })
    await versionRow.getByRole('button', { name: 'Publicar' }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Publicar' })
      .click()
    await expect(versionRow.getByText('Publicada')).toBeVisible({
      timeout: 20_000,
    })

    const versions = await serviceJson<Array<{ id: string }>>(
      `app_versions?version=eq.${encodeURIComponent(appVersion)}&select=id`,
    )
    createdVersionId = versions[0]?.id ?? null
    await expect
      .poll(
        async () => {
          const values = await serviceJson<Array<{ value: string }>>(
            'global_settings?key=eq.current_version&select=value',
          )
          return values[0]?.value
        },
        { timeout: 20_000 },
      )
      .toBe(appVersion)
    const notices = await serviceJson<unknown[]>(
      `notifications?user_id=eq.${userId}&data->>version_id=eq.${createdVersionId}&select=id`,
    )
    expect(notices).toHaveLength(1)

    await safeServiceDelete(
      `notifications?data->>version_id=eq.${createdVersionId}`,
    )
    await safeServiceDelete(`app_versions?id=eq.${createdVersionId}`)
    createdVersionId = null
    await serviceJson('global_settings?key=eq.current_version', {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ value: previousCurrentVersion }),
    })

    await page.getByRole('tab', { name: 'Avisos' }).click()
    await page.getByRole('button', { name: 'Nuevo aviso' }).click()
    const noticeDialog = page.getByRole('dialog')
    await noticeDialog.getByLabel('Título en español').fill(noticeTitle)
    await noticeDialog.getByLabel('Título en inglés').fill('E2E notice')
    await noticeDialog.getByLabel('Texto en español').fill('Texto del aviso.')
    await noticeDialog.getByLabel('Texto en inglés').fill('Notice body.')
    await noticeDialog.getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByRole('row', { name: new RegExp(noticeTitle) })).toBeVisible()
    const noticeRows = await serviceJson<Array<{ id: string }>>(
      `notices?title_es=eq.${encodeURIComponent(noticeTitle)}&select=id`,
    )
    if (noticeRows[0]) await safeServiceDelete(`notices?id=eq.${noticeRows[0].id}`)

    await page.getByRole('tab', { name: 'Categorías' }).click()
    await page.getByRole('button', { name: 'Nueva categoría' }).click()
    const categoryDialog = page.getByRole('dialog')
    await categoryDialog.getByLabel('Slug').fill(categorySlug)
    await categoryDialog.getByLabel('Nombre en español').fill('Categoría E2E')
    await categoryDialog.getByLabel('Nombre en inglés').fill('E2E category')
    await categoryDialog.getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByRole('row', { name: new RegExp(categorySlug) })).toBeVisible()
    const categoryRows = await serviceJson<Array<{ id: string }>>(
      `poi_categories?slug=eq.${encodeURIComponent(categorySlug)}&select=id`,
    )
    if (categoryRows[0]) await safeServiceDelete(`poi_categories?id=eq.${categoryRows[0].id}`)

    await page.getByRole('tab', { name: 'Regiones' }).click()
    await page.getByRole('button', { name: 'Nueva región' }).click()
    const regionDialog = page.getByRole('dialog')
    await regionDialog.getByLabel('Slug').fill(regionSlug)
    await regionDialog.getByLabel('Nombre en español').fill('Región E2E')
    await regionDialog.getByLabel('Nombre en inglés').fill('E2E region')
    await regionDialog.getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByRole('row', { name: new RegExp(regionSlug) })).toBeVisible()
    const regionRows = await serviceJson<Array<{ id: string }>>(
      `offline_regions?slug=eq.${encodeURIComponent(regionSlug)}&select=id`,
    )
    if (regionRows[0]) await safeServiceDelete(`offline_regions?id=eq.${regionRows[0].id}`)
  } finally {
    if (!createdVersionId) {
      const fallbackVersion = await serviceJson<Array<{ id: string }>>(
        `app_versions?version=eq.${encodeURIComponent(appVersion)}&select=id`,
      ).catch(() => [])
      createdVersionId = fallbackVersion[0]?.id ?? null
    }
    if (createdVersionId) {
      await safeServiceDelete(
        `notifications?data->>version_id=eq.${createdVersionId}`,
      )
      await safeServiceDelete(`app_versions?id=eq.${createdVersionId}`)
    }
    await serviceJson('global_settings?key=eq.current_version', {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ value: previousCurrentVersion }),
    })
    if (createdLegalId) {
      await safeServiceDelete(`legal_acceptances?document_id=eq.${createdLegalId}`)
      await safeServiceDelete(`legal_documents?id=eq.${createdLegalId}`)
    } else {
      const fallback = await serviceJson<Array<{ id: string }>>(
        `legal_documents?version=eq.${encodeURIComponent(legalVersion)}&select=id`,
      )
      if (fallback[0]) {
        await safeServiceDelete(
          `legal_acceptances?document_id=eq.${fallback[0].id}`,
        )
        await safeServiceDelete(`legal_documents?id=eq.${fallback[0].id}`)
      }
    }
    if (terms?.id) {
      await serviceJson(`legal_documents?id=eq.${terms.id}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ is_active: true }),
      })
    }
    const fallbackNotice = await serviceJson<Array<{ id: string }>>(
      `notices?title_es=eq.${encodeURIComponent(noticeTitle)}&select=id`,
    )
    if (fallbackNotice[0]) await safeServiceDelete(`notices?id=eq.${fallbackNotice[0].id}`)
    await safeServiceDelete(`poi_categories?slug=eq.${encodeURIComponent(categorySlug)}`)
    await safeServiceDelete(`offline_regions?slug=eq.${encodeURIComponent(regionSlug)}`)
    if (userId) await deleteUser(userId)
    if (adminId) await deleteUser(adminId)
  }
})

test('moderación, tickets, baneo y auditoría desde el panel', async ({
  page,
}) => {
  test.setTimeout(240_000)
  const stamp = Date.now()
  const adminEmail = `admin-moderation-${stamp}@nortia.local`
  const ownerEmail = `admin-moderation-owner-${stamp}@nortia.local`
  const reporterEmail = `admin-moderation-reporter-${stamp}@nortia.local`
  const subject = `Ticket E2E ${stamp}`
  const placeName = `Lugar moderación ${stamp}`
  let adminId: string | null = null
  let ownerId: string | null = null
  let reporterId: string | null = null
  let placeId: string | null = null
  let pendingPhotoId: string | null = null
  let flaggedPhotoId: string | null = null
  let reportId: string | null = null
  let ticketId: string | null = null

  try {
    adminId = await createConfirmedUser(adminEmail, PASSWORD)
    ownerId = await createConfirmedUser(ownerEmail, PASSWORD)
    reporterId = await createConfirmedUser(reporterEmail, PASSWORD)
    await promoteAdmin(adminId, 'super_admin')

    const place = await serviceInsert<{ id: string }>('saved_places', {
      user_id: ownerId,
      name: placeName,
      latitude: 24.14,
      longitude: -110.31,
    })
    placeId = place.id

    const pendingPhoto = await serviceInsert<{ id: string }>('photos', {
      user_id: ownerId,
      place_id: placeId,
      bucket_name: 'place-photos',
      object_path: `${ownerId}/pending-${stamp}.png`,
      mime_type: 'image/png',
      size_bytes: 128,
      status: 'pending',
      visibility: 'public',
    })
    pendingPhotoId = pendingPhoto.id

    const flaggedPhoto = await serviceInsert<{ id: string }>('photos', {
      user_id: ownerId,
      place_id: placeId,
      bucket_name: 'place-photos',
      object_path: `${ownerId}/flagged-${stamp}.png`,
      mime_type: 'image/png',
      size_bytes: 128,
      status: 'approved',
      visibility: 'public',
    })
    flaggedPhotoId = flaggedPhoto.id

    const firstReport = await serviceInsert<{ id: string }>('photo_reports', {
      photo_id: flaggedPhotoId,
      reporter_id: ownerId,
      reason: 'spam',
      source: 'user',
    })
    reportId = firstReport.id
    await serviceInsert('photo_reports', {
      photo_id: flaggedPhotoId,
      reporter_id: reporterId,
      reason: 'spam',
      source: 'user',
    })
    await serviceInsert('photo_reports', {
      photo_id: flaggedPhotoId,
      reporter_id: adminId,
      reason: 'spam',
      source: 'user',
    })

    const ticket = await serviceInsert<{ id: string }>('support_tickets', {
      user_id: ownerId,
      subject,
      description: 'Descripción del ticket de prueba.',
      category: 'account',
      priority: 'normal',
    })
    ticketId = ticket.id

    await loginAdmin(page, adminEmail)

    await page.getByRole('link', { name: 'Moderación', exact: true }).click()
    const pendingCard = page.getByTestId(`moderation-photo-${pendingPhotoId}`)
    await expect(pendingCard).toBeVisible({ timeout: 20_000 })
    await pendingCard.getByRole('button', { name: 'Aprobar' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click()
    await expect(page.getByText('Foto aprobada.')).toBeVisible({ timeout: 20_000 })

    const approved = await serviceJson<Array<{ status: string }>>(
      `photos?id=eq.${pendingPhotoId}&select=status`,
    )
    expect(approved[0]?.status).toBe('approved')

    await page.getByRole('tab', { name: /Reportes/ }).click()
    const reportCard = page.getByTestId(`moderation-report-${reportId}`)
    await expect(reportCard).toBeVisible({ timeout: 20_000 })
    await reportCard
      .getByRole('button', { name: 'Resolver y rechazar' })
      .click()
    await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click()
    await expect(page.getByText('Reporte resuelto y foto rechazada.')).toBeVisible({
      timeout: 20_000,
    })

    const rejected = await serviceJson<Array<{ status: string }>>(
      `photos?id=eq.${flaggedPhotoId}&select=status`,
    )
    expect(rejected[0]?.status).toBe('rejected')
    const reports = await serviceJson<Array<{ status: string }>>(
      `photo_reports?photo_id=eq.${flaggedPhotoId}&select=status`,
    )
    expect(reports.every((report) => report.status === 'resolved')).toBe(true)

    await page.getByRole('link', { name: 'Tickets', exact: true }).click()
    const ticketRow = page.getByRole('row', { name: new RegExp(subject) })
    await expect(ticketRow).toBeVisible()
    await ticketRow.getByRole('button', { name: 'Abrir' }).click()
    const ticketDialog = page.getByRole('dialog')
    await ticketDialog.getByLabel('Asignado').selectOption(adminId)
    await ticketDialog
      .getByRole('button', { name: 'Guardar asignación' })
      .click()
    await expect(page.getByText('Ticket asignado.')).toBeVisible()
    await ticketDialog
      .getByLabel('Respuesta al usuario')
      .fill('Estamos revisando el caso.')
    await ticketDialog
      .getByRole('button', { name: 'Guardar respuesta' })
      .click()
    await expect(
      page.getByText('Respuesta guardada; el ticket está en curso.'),
    ).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(ticketDialog).toBeHidden()

    const storedTicket = await serviceJson<
      Array<{ status: string; admin_notes: string; assigned_to: string }>
    >(`support_tickets?id=eq.${ticketId}&select=status,admin_notes,assigned_to`)
    expect(storedTicket[0]?.status).toBe('in_progress')
    expect(storedTicket[0]?.admin_notes).toBe('Estamos revisando el caso.')
    expect(storedTicket[0]?.assigned_to).toBe(adminId)

    await page.getByRole('link', { name: 'Usuarios', exact: true }).click()
    await page.getByLabel('Buscar').fill(ownerEmail)
    const ownerRow = page.getByRole('row', { name: new RegExp(ownerEmail) })
    await expect(ownerRow).toBeVisible()
    await ownerRow.getByRole('button', { name: 'Banear' }).click()
    const banDialog = page.getByRole('dialog')
    await banDialog.getByLabel('Motivo').fill('Contenido repetido')
    await banDialog.getByLabel('Duración').selectOption('24')
    await banDialog.getByRole('button', { name: 'Banear cuenta' }).click()
    await expect(page.getByText('Cuenta baneada.')).toBeVisible()

    expect(await passwordGrant(ownerEmail)).toBe(false)
    const bannedProfile = await serviceJson<
      Array<{ banned_at: string | null; ban_expires_at: string | null }>
    >(`profiles?id=eq.${ownerId}&select=banned_at,ban_expires_at`)
    expect(bannedProfile[0]?.banned_at).toBeTruthy()
    expect(bannedProfile[0]?.ban_expires_at).toBeTruthy()

    await page.getByLabel('Buscar').fill(ownerEmail)
    const bannedRow = page.getByRole('row', { name: new RegExp(ownerEmail) })
    await bannedRow.getByRole('button', { name: 'Desbanear' }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Desbanear' })
      .click()
    await expect(page.getByText('Cuenta desbaneada.')).toBeVisible()
    expect(await passwordGrant(ownerEmail)).toBe(true)

    await page.getByRole('link', { name: 'Auditoría', exact: true }).click()
    await page.getByLabel('Filtrar por acción').selectOption('photo_approved')
    await expect(page.getByRole('cell', { name: 'Foto aprobada' }).first()).toBeVisible()
    await page.getByLabel('Filtrar por acción').selectOption('user_banned')
    await expect(page.getByRole('cell', { name: 'Cuenta baneada' }).first()).toBeVisible()
  } finally {
    if (ticketId) await safeServiceDelete(`support_tickets?id=eq.${ticketId}`)
    if (flaggedPhotoId) await safeServiceDelete(`photos?id=eq.${flaggedPhotoId}`)
    if (pendingPhotoId) await safeServiceDelete(`photos?id=eq.${pendingPhotoId}`)
    if (placeId) await safeServiceDelete(`saved_places?id=eq.${placeId}`)
    if (reporterId) await deleteUser(reporterId)
    if (ownerId) await deleteUser(ownerId)
    if (adminId) await deleteUser(adminId)
  }
})
