import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import {
  createConfirmedUser,
  deleteUser,
  findUserByEmail,
  promoteAdmin,
  readEnv,
  totpCode,
} from './helpers'

const PASSWORD = 'Nortia-local-2026'
const ADMIN_URL = 'http://localhost:5174'

function serviceHeaders() {
  const env = readEnv()
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY
  return {
    key,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
  }
}

async function serviceGet<T>(path: string): Promise<T> {
  const env = readEnv()
  const { headers } = serviceHeaders()
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    headers,
  })
  return (await response.json()) as T
}

async function insertTargetData(userId: string) {
  const env = readEnv()
  const { headers } = serviceHeaders()

  const placeResponse = await fetch(
    `${env.SUPABASE_URL}/rest/v1/saved_places?select=id`,
    {
      method: 'POST',
      headers: { ...headers, Prefer: 'return=representation' },
      body: JSON.stringify({
        user_id: userId,
        name: 'Lugar del usuario de prueba',
        latitude: 24.14,
        longitude: -110.31,
      }),
    },
  )
  const [place] = (await placeResponse.json()) as Array<{ id: string }>

  const photoResponse = await fetch(
    `${env.SUPABASE_URL}/rest/v1/photos?select=id`,
    {
      method: 'POST',
      headers: { ...headers, Prefer: 'return=representation' },
      body: JSON.stringify({
        user_id: userId,
        place_id: place.id,
        bucket_name: 'place-photos',
        object_path: `${userId}/cascade.jpg`,
        mime_type: 'image/jpeg',
        size_bytes: 1024,
        status: 'approved',
        visibility: 'private',
      }),
    },
  )
  const [photo] = (await photoResponse.json()) as Array<{ id: string }>

  const trackResponse = await fetch(
    `${env.SUPABASE_URL}/rest/v1/tracks?select=id`,
    {
      method: 'POST',
      headers: { ...headers, Prefer: 'return=representation' },
      body: JSON.stringify({
        user_id: userId,
        name: 'Recorrido de prueba',
        mode: 'walk',
        started_at: new Date().toISOString(),
        distance_m: 100,
        duration_s: 60,
      }),
    },
  )
  const [track] = (await trackResponse.json()) as Array<{ id: string }>

  return {
    placeId: place.id,
    photoId: photo.id,
    trackId: track.id,
  }
}

async function loginAdmin(page: Page, email: string) {
  await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
  await page.goto(`${ADMIN_URL}/login`)
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
}

test('admin: login, métricas, usuarios, roles, auditoría y borrado en cascada', async ({
  page,
}) => {
  test.setTimeout(180_000)
  const stamp = Date.now()
  const adminEmail = `admin-super-${stamp}@nortia.local`
  const targetEmail = `admin-target-${stamp}@nortia.local`
  let adminId: string | null = null
  let targetId: string | null = null

  try {
    adminId = await createConfirmedUser(adminEmail, PASSWORD)
    targetId = await createConfirmedUser(targetEmail, PASSWORD)
    await promoteAdmin(adminId, 'super_admin')
    await insertTargetData(targetId)

    await loginAdmin(page, adminEmail)
    await expect(page).toHaveURL(/\/overview$/, { timeout: 30_000 })
    await expect(
      page.getByRole('heading', { name: 'Resumen' }),
    ).toBeVisible()
    await expect(page.getByText('Usuarios totales')).toBeVisible()
    await expect(page.getByText('Tickets abiertos')).toBeVisible()

    await page.getByRole('link', { name: 'Usuarios', exact: true }).click()
    await expect(
      page.getByRole('heading', { name: 'Usuarios' }),
    ).toBeVisible()

    await page.getByLabel('Buscar').fill(targetEmail)
    const row = page.getByRole('row', { name: new RegExp(targetEmail) })
    await expect(row).toBeVisible({ timeout: 10_000 })

    await row
      .getByRole('switch', { name: `Premium ${targetEmail}` })
      .click()
    await expect(page.getByText('Premium activado.')).toBeVisible()

    await row
      .getByRole('switch', { name: `Rol ${targetEmail}` })
      .click()
    await expect(page.getByText('Rol actualizado.')).toBeVisible()
    await expect(row.getByText('Admin', { exact: true })).toBeVisible()

    await row.getByRole('button', { name: 'Ver detalle' }).click()
    const dialog = page.getByRole('dialog')
    await expect(
      dialog.getByRole('heading', { name: 'Detalle de usuario' }),
    ).toBeVisible()
    await expect(dialog.getByTestId('user-detail-places')).toContainText('1')
    await expect(dialog.getByTestId('user-detail-photos')).toContainText('1')
    await expect(dialog.getByTestId('user-detail-tracks')).toContainText('1')
    await dialog.getByRole('button', { name: 'Cerrar' }).click()

    await page.getByRole('link', { name: 'Auditoría', exact: true }).click()
    await expect(
      page.getByRole('heading', { name: 'Auditoría' }),
    ).toBeVisible()
    await page
      .getByLabel('Filtrar por acción')
      .selectOption('user_role_changed')
    await expect(
      page.getByRole('cell', { name: 'Rol cambiado' }).first(),
    ).toBeVisible()
    await expect(page.getByText(adminEmail).first()).toBeVisible()

    const today = new Date()
    const yesterday = new Date(today)
    yesterday.setDate(today.getDate() - 1)
    const tomorrow = new Date(today)
    tomorrow.setDate(today.getDate() + 1)
    const isoDay = (date: Date) =>
      [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0'),
      ].join('-')

    await page.getByLabel('Desde').fill('2099-01-01')
    await page.getByLabel('Hasta').fill('2099-12-31')
    await expect(page.getByText('No hay registros que coincidan.')).toBeVisible()

    await page.getByLabel('Desde').fill(isoDay(yesterday))
    await page.getByLabel('Hasta').fill(isoDay(tomorrow))
    await expect(
      page.getByRole('cell', { name: 'Rol cambiado' }).first(),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Limpiar filtros' }).click()
    await expect(
      page.getByLabel('Filtrar por acción'),
    ).toHaveValue('all')

    await page.getByRole('link', { name: 'Usuarios', exact: true }).click()
    await page.getByLabel('Buscar').fill(targetEmail)
    const deleteRow = page.getByRole('row', { name: new RegExp(targetEmail) })
    await deleteRow.getByRole('button', { name: 'Eliminar cuenta' }).click()
    await expect(
      page.getByRole('heading', { name: '¿Eliminar esta cuenta?' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Sí, eliminar cuenta' }).click()
    await expect(page.getByText('Cuenta eliminada.')).toBeVisible({
      timeout: 30_000,
    })

    expect(await findUserByEmail(targetEmail)).toBeNull()
    expect(
      await serviceGet<unknown[]>(
        `profiles?id=eq.${targetId}&select=id`,
      ),
    ).toHaveLength(0)
    expect(
      await serviceGet<unknown[]>(
        `saved_places?user_id=eq.${targetId}&select=id`,
      ),
    ).toHaveLength(0)
    expect(
      await serviceGet<unknown[]>(
        `photos?user_id=eq.${targetId}&select=id`,
      ),
    ).toHaveLength(0)
    expect(
      await serviceGet<unknown[]>(
        `tracks?user_id=eq.${targetId}&select=id`,
      ),
    ).toHaveLength(0)
    await expect
      .poll(
        async () =>
          (
            await serviceGet<unknown[]>(
              `admin_audit_log?action=eq.user_deleted&entity_id=eq.${targetId}&select=id`,
            )
          ).length,
        { timeout: 10_000 },
      )
      .toBe(1)
  } finally {
    if (targetId) await deleteUser(targetId)
    if (adminId) await deleteUser(adminId)
  }
})

test('admin: una cuenta normal no entra y un admin no cambia roles', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const stamp = Date.now()
  const normalEmail = `admin-normal-user-${stamp}@nortia.local`
  const adminEmail = `admin-normal-${stamp}@nortia.local`
  const targetEmail = `admin-normal-target-${stamp}@nortia.local`
  let normalId: string | null = null
  let adminId: string | null = null
  let targetId: string | null = null

  try {
    normalId = await createConfirmedUser(normalEmail, PASSWORD)
    adminId = await createConfirmedUser(adminEmail, PASSWORD)
    targetId = await createConfirmedUser(targetEmail, PASSWORD)
    await promoteAdmin(adminId, 'admin')

    await loginAdmin(page, normalEmail)
    await expect(
      page.getByText('Esta cuenta no tiene acceso al panel.'),
    ).toBeVisible({ timeout: 30_000 })

    await page.getByLabel('Correo electrónico').fill(adminEmail)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL(/\/overview$/, { timeout: 30_000 })

    await page.getByRole('link', { name: 'Usuarios', exact: true }).click()
    await page.getByLabel('Buscar').fill(targetEmail)
    const row = page.getByRole('row', { name: new RegExp(targetEmail) })
    await expect(row).toBeVisible()
    await expect(
      row.getByRole('switch', { name: `Rol ${targetEmail}` }),
    ).toHaveCount(0)
    await expect(
      row.getByRole('switch', { name: `Premium ${targetEmail}` }),
    ).toBeVisible()
  } finally {
    if (targetId) await deleteUser(targetId)
    if (adminId) await deleteUser(adminId)
    if (normalId) await deleteUser(normalId)
  }
})

/** Activa la app de autenticación en la cuenta y devuelve su secreto. */
async function enrollTotp(email: string): Promise<string> {
  const env = readEnv()
  const call = async (path: string, body: unknown, token?: string) => {
    const response = await fetch(`${env.SUPABASE_URL}/auth/v1/${path}`, {
      method: 'POST',
      headers: {
        apikey: env.ANON_KEY,
        Authorization: `Bearer ${token ?? env.ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    expect(response.ok).toBe(true)
    return response.json()
  }
  const { access_token: token } = await call('token?grant_type=password', {
    email,
    password: PASSWORD,
  })
  const factor = await call('factors', { factor_type: 'totp' }, token)
  const challenge = await call(`factors/${factor.id}/challenge`, {}, token)
  await call(
    `factors/${factor.id}/verify`,
    { challenge_id: challenge.id, code: await totpCode(factor.totp.secret) },
    token,
  )
  return factor.totp.secret
}

test('admin: pide el código si la cuenta usa app de autenticación', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const email = `admin-mfa-${Date.now()}@nortia.local`
  let adminId: string | null = null

  try {
    adminId = await createConfirmedUser(email, PASSWORD)
    await promoteAdmin(adminId, 'admin')
    const secret = await enrollTotp(email)

    await loginAdmin(page, email)
    await expect(
      page.getByRole('heading', { name: 'Verificación en dos pasos' }),
    ).toBeVisible({ timeout: 30_000 })

    await page.goto(`${ADMIN_URL}/overview`)
    await expect(page).toHaveURL(/\/login$/)

    await page.getByLabel('Código').fill('000000')
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page.getByText('El código no es válido')).toBeVisible()

    await page.getByLabel('Código').fill(await totpCode(secret))
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL(/\/overview$/, { timeout: 30_000 })
  } finally {
    if (adminId) await deleteUser(adminId)
  }
})

test('admin: el login cambia de idioma sin recargar', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
  await page.goto(`${ADMIN_URL}/login`)
  await expect(
    page.getByRole('heading', { name: 'Acceso del equipo' }),
  ).toBeVisible()
  await page.getByRole('combobox').selectOption('en')
  await expect(page.getByRole('heading', { name: 'Team access' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page).toHaveTitle('Nortia · Admin')
})

test('admin: revisa y resuelve los errores que informan las apps', async ({
  page,
}) => {
  const stamp = Date.now()
  const version = `e2e-${stamp}`
  const env = readEnv()
  let adminId: string | null = null

  try {
    adminId = await createConfirmedUser(`admin-errors-${stamp}@nortia.local`, PASSWORD)
    await promoteAdmin(adminId, 'admin')
    const anonKey = env.ANON_KEY || env.VITE_SUPABASE_ANON_KEY
    const response = await fetch(
      `${env.SUPABASE_URL}/rest/v1/rpc/report_client_error`,
      {
        method: 'POST',
        headers: { apikey: anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          p_app: 'android',
          p_version: version,
          p_message: 'IllegalStateException: prueba',
          p_stack: 'IllegalStateException: prueba\nat Foo.bar(SourceFile:12)',
          p_screen: 'Navigation',
        }),
      },
    )
    expect(response.ok).toBe(true)

    await loginAdmin(page, `admin-errors-${stamp}@nortia.local`)
    await page.getByRole('link', { name: 'Errores' }).click()
    await page.getByLabel('Filtrar por versión').fill(version)

    const row = page.getByRole('row').filter({ hasText: version })
    await expect(row).toContainText('IllegalStateException: prueba')
    await row.getByText('Ver traza').click()
    await expect(row.getByText('at Foo.bar(SourceFile:12)')).toBeVisible()

    await row.getByRole('button', { name: 'Marcar resuelto' }).click()
    await expect(row).toHaveCount(0)
    await page.getByRole('switch', { name: 'Mostrar resueltos' }).click()
    await expect(row.getByRole('button', { name: 'Reabrir' })).toBeVisible()
  } finally {
    const { headers } = serviceHeaders()
    await fetch(`${env.SUPABASE_URL}/rest/v1/client_errors?version=eq.${version}`, {
      method: 'DELETE',
      headers,
    })
    if (adminId) await deleteUser(adminId)
  }
})
