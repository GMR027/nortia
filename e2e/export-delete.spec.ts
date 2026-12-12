import { expect, test } from './fixtures'
import { unzipSync } from 'fflate'
import {
  clearMailFor,
  createConfirmedUser,
  deleteUser,
  readEnv,
} from './helpers'

const PASSWORD = 'Nortia-local-2026'
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

function serviceHeaders(): Record<string, string> {
  const env = readEnv()
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  }
}

async function insertRow(
  table: string,
  row: Record<string, unknown>,
): Promise<Array<Record<string, unknown>>> {
  const env = readEnv()
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: { ...serviceHeaders(), Prefer: 'return=representation' },
    body: JSON.stringify(row),
  })

  if (!response.ok) {
    throw new Error(`No pudimos preparar ${table}: ${response.status}`)
  }

  return (await response.json()) as Array<Record<string, unknown>>
}

test('exportación ZIP y eliminación de cuenta con cascada y auditoría', async ({ page }) => {
  test.setTimeout(150_000)
  const stamp = Date.now()
  const email = `danger-${stamp}@nortia.local`
  const username = `danger_${stamp}`
  const env = readEnv()
  let userId: string | null = null
  let documentId: string | null = null
  let auditId: string | null = null
  let termsAcceptedAt: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD, username)
    const place = (
      await insertRow('saved_places', {
        user_id: userId,
        name: 'Plaza de prueba',
        latitude: 24.14,
        longitude: -110.31,
        address: 'La Paz',
      })
    )[0]

    const photoPath = `${userId}/${place.id}.png`
    const photoResponse = await fetch(
      `${env.SUPABASE_URL}/storage/v1/object/place-photos/${photoPath}`,
      {
        method: 'POST',
        headers: {
          apikey: serviceHeaders().apikey,
          Authorization: serviceHeaders().Authorization,
          'Content-Type': 'image/png',
          'x-upsert': 'true',
        },
        body: PNG_1X1,
      },
    )
    expect(photoResponse.ok).toBe(true)

    await insertRow('photos', {
      user_id: userId,
      place_id: place.id,
      bucket_name: 'place-photos',
      object_path: photoPath,
      mime_type: 'image/png',
      size_bytes: PNG_1X1.length,
      caption: 'Foto de prueba',
    })

    await insertRow('tracks', {
      user_id: userId,
      name: 'Ruta de prueba',
      mode: 'walk',
      started_at: new Date(Date.now() - 3_600_000).toISOString(),
      ended_at: new Date().toISOString(),
      distance_m: 1200,
      duration_s: 3600,
    })

    const document = (
      await insertRow('legal_documents', {
        type: 'terms',
        version: `test-${stamp}`,
        title_es: 'Términos de prueba',
        title_en: 'Test terms',
        content_es: 'Texto de prueba',
        content_en: 'Test text',
        is_active: false,
      })
    )[0]

    documentId = String(document.id)
    termsAcceptedAt = new Date().toISOString()
    await insertRow('legal_acceptances', {
      user_id: userId,
      document_id: document.id,
      accepted_at: termsAcceptedAt,
    })

    await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
    await page.goto('/login')
    await page.getByLabel('Correo electrónico').fill(email)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })

    await page.goto('/settings/danger-zone')
    await expect(page.getByRole('heading', { name: 'Zona de peligro' })).toBeVisible()
    await page.getByRole('button', { name: 'Exportar mis datos' }).click()
    await expect(page.getByText('Tu archivo está listo.')).toBeVisible({ timeout: 30_000 })

    const downloadLink = page.getByRole('link', { name: 'Descargar ZIP' })
    const downloadUrl = await downloadLink.getAttribute('href')
    expect(downloadUrl).toBeTruthy()

    const zipResponse = await fetch(downloadUrl!)
    expect(zipResponse.status).toBe(200)
    const zip = new Uint8Array(await zipResponse.arrayBuffer())
    const files = unzipSync(zip)
    expect(files['datos.json']).toBeTruthy()
    expect(files['LEEME.txt']).toBeTruthy()

    const exported = JSON.parse(new TextDecoder().decode(files['datos.json'])) as {
      profile: { username: string }
      saved_places: unknown[]
      photos: unknown[]
      tracks: unknown[]
      legal_acceptances: unknown[]
    }

    expect(exported.profile.username).toBe(username)
    expect(exported.saved_places).toHaveLength(1)
    expect(exported.photos).toHaveLength(1)
    expect(exported.tracks).toHaveLength(1)
    expect(exported.legal_acceptances.length).toBeGreaterThanOrEqual(1)
    expect(exported.legal_acceptances).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'terms',
          version: `test-${stamp}`,
        }),
      ]),
    )
    expect(Object.keys(files).some((name) => name.startsWith('fotos/'))).toBe(true)

    const exportRowsResponse = await fetch(
      `${env.SUPABASE_URL}/rest/v1/data_exports?select=status,format,bucket_name,expires_at&user_id=eq.${userId}`,
      { headers: serviceHeaders() },
    )
    const exportRows = (await exportRowsResponse.json()) as Array<{
      status: string
      format: string
      bucket_name: string
      expires_at: string
    }>

    expect(exportRows).toHaveLength(1)
    expect(exportRows[0]).toMatchObject({
      status: 'ready',
      format: 'zip',
      bucket_name: 'user-exports',
    })
    expect(exportRows[0].expires_at).toBeTruthy()

    const deleteInput = page.getByLabel('Escribe ELIMINAR para confirmar')
    await deleteInput.fill('BORRAR')
    await expect(page.getByRole('button', { name: 'Eliminar mi cuenta' })).toBeDisabled()
    await deleteInput.fill('ELIMINAR')
    await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click()
    await expect(page.getByRole('heading', { name: '¿Eliminar tu cuenta?' })).toBeVisible()
    await page.getByRole('button', { name: 'Sí, eliminar mi cuenta' }).click()

    await expect(page).toHaveURL(/\/login$/, { timeout: 30_000 })
    await expect(
      page.getByText('Tu cuenta se eliminó. Puedes crear otra cuando quieras.'),
    ).toBeVisible()

    const deletedUser = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users/${userId}`, {
      headers: serviceHeaders(),
    })
    expect(deletedUser.status).toBe(404)

    const cascadeChecks = [
      ['profiles', 'id'],
      ['saved_places', 'user_id'],
      ['photos', 'user_id'],
      ['tracks', 'user_id'],
      ['legal_acceptances', 'user_id'],
      ['data_exports', 'user_id'],
    ] as const

    for (const [table, column] of cascadeChecks) {
      const response = await fetch(
        `${env.SUPABASE_URL}/rest/v1/${table}?select=${column}&${column}=eq.${userId}`,
        { headers: serviceHeaders() },
      )
      expect(await response.json()).toEqual([])
    }

    const auditResponse = await fetch(
      `${env.SUPABASE_URL}/rest/v1/admin_audit_log?select=id,action,entity_id,details,created_at&order=created_at.desc&limit=1`,
      { headers: serviceHeaders() },
    )
    const audit = (await auditResponse.json()) as Array<{
      id: string
      action: string
      entity_id: string
      details: { email_hash: string; terms_accepted_at: string | null }
    }>

    auditId = audit[0].id
    expect(audit[0].action).toBe('account_deleted')
    expect(audit[0].entity_id).toMatch(/^[a-f0-9]{64}$/)
    expect(audit[0].details.email_hash).toBe(audit[0].entity_id)
    expect(audit[0].details.email_hash).not.toContain(email)
    expect(audit[0].details.terms_accepted_at).toBeTruthy()

    const storageResponse = await fetch(
      `${env.SUPABASE_URL}/rest/v1/objects?select=bucket_id,name&name=like.${encodeURIComponent(`${userId}/%`)}`,
      {
        headers: {
          ...serviceHeaders(),
          'Accept-Profile': 'storage',
        },
      },
    )
    const storageObjects = (await storageResponse.json()) as unknown[]
    expect(storageObjects).toHaveLength(0)
  } finally {
    if (userId) await deleteUser(userId)
    if (documentId) {
      await fetch(`${env.SUPABASE_URL}/rest/v1/legal_documents?id=eq.${documentId}`, {
        method: 'DELETE',
        headers: serviceHeaders(),
      })
    }
    if (auditId) {
      await fetch(`${env.SUPABASE_URL}/rest/v1/admin_audit_log?id=eq.${auditId}`, {
        method: 'DELETE',
        headers: serviceHeaders(),
      })
    }
    await clearMailFor(email)
    expect(termsAcceptedAt).toBeTruthy()
  }
})
