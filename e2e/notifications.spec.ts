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

async function insertNotification(
  userId: string,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const { baseUrl, headers } = serviceConfig()
  const response = await fetch(`${baseUrl}/rest/v1/notifications?select=id`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'return=representation' },
    body: JSON.stringify({
      user_id: userId,
      type: 'system',
      category: 'system',
      title_es: 'Aviso de prueba',
      title_en: 'Test notice',
      body_es: 'Este aviso llega sin recargar.',
      body_en: 'This notice arrives without a reload.',
      ...overrides,
    }),
  })

  if (!response.ok) {
    throw new Error(`No pude insertar el aviso: ${response.status}`)
  }

  const rows = (await response.json()) as Array<{ id: string }>
  return rows[0].id
}

async function getNotifications(userId: string) {
  const { baseUrl, headers } = serviceConfig()
  const response = await fetch(
    `${baseUrl}/rest/v1/notifications?select=id,category,read_at&user_id=eq.${userId}&order=created_at.desc`,
    { headers },
  )
  return (await response.json()) as Array<{
    id: string
    category: string
    read_at: string | null
  }>
}

async function setPreferences(
  userId: string,
  patch: Record<string, unknown>,
): Promise<void> {
  const { baseUrl, headers } = serviceConfig()
  const response = await fetch(
    `${baseUrl}/rest/v1/notification_preferences?user_id=eq.${userId}`,
    {
      method: 'PATCH',
      headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify(patch),
    },
  )
  if (!response.ok) {
    throw new Error(`No pude guardar preferencias: ${response.status}`)
  }
}

async function callSendPush(notificationId: string) {
  const { baseUrl, key } = serviceConfig()
  const response = await fetch(`${baseUrl}/functions/v1/send-push`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ notification_id: notificationId }),
  })
  return {
    status: response.status,
    body: (await response.json()) as {
      sent?: number
      blocked?: string | null
      error?: string
    },
  }
}

function bell(page: Page, count: number) {
  return page.getByRole('button', {
    name: new RegExp(`Notificaciones, ${count} sin leer`),
  })
}

test('notificaciones: badge en vivo, lectura y marcar todas', async ({ page }) => {
  test.setTimeout(120_000)
  const email = `notifications-badge-${Date.now()}@nortia.local`
  const userId = await createConfirmedUser(email, PASSWORD)

  try {
    await login(page, email)

    const firstId = await insertNotification(userId)
    await expect(bell(page, 1)).toBeVisible({ timeout: 20_000 })

    await bell(page, 1).click()
    const dialog = page.getByRole('dialog', { name: 'Avisos' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('Aviso de prueba')).toBeVisible()
    await expect(dialog.getByText('Hoy')).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await bell(page, 1).click()
    await expect(dialog).toBeVisible()

    await dialog.getByRole('button', { name: /Aviso de prueba/ }).click()
    await expect(dialog).toBeHidden()
    await expect
      .poll(async () => (await getNotifications(userId)).find((row) => row.id === firstId)?.read_at)
      .not.toBeNull()

    await insertNotification(userId, {
      title_es: 'Segundo aviso',
      title_en: 'Second notice',
    })
    await insertNotification(userId, {
      title_es: 'Tercer aviso',
      title_en: 'Third notice',
    })
    await expect(bell(page, 2)).toBeVisible({ timeout: 20_000 })

    await bell(page, 2).click()
    await page
      .getByRole('dialog', { name: 'Avisos' })
      .getByRole('button', { name: 'Marcar todas como leídas' })
      .click()

    await expect(bell(page, 1)).toBeHidden({ timeout: 20_000 })
    await expect
      .poll(async () => (await getNotifications(userId)).every((row) => row.read_at))
      .toBe(true)
  } finally {
    await deleteUser(userId)
  }
})

test('notificaciones: filtros por categoría y preferencias', async ({ page }) => {
  test.setTimeout(120_000)
  const email = `notifications-filter-${Date.now()}@nortia.local`
  const userId = await createConfirmedUser(email, PASSWORD)

  try {
    await login(page, email)

    const systemId = await insertNotification(userId, {
      category: 'system',
      title_es: 'Aviso del sistema',
      title_en: 'System notice',
    })
    const socialId = await insertNotification(userId, {
      category: 'social',
      title_es: 'Aviso social',
      title_en: 'Social notice',
    })

    await expect(bell(page, 2)).toBeVisible({ timeout: 20_000 })
    await bell(page, 2).click()

    const dialog = page.getByRole('dialog', { name: 'Avisos' })
    await expect(dialog.getByText('Aviso del sistema')).toBeVisible()
    await expect(dialog.getByText('Aviso social')).toBeVisible()

    await dialog.getByRole('button', { name: 'Social', exact: true }).click()
    await expect(dialog.getByText('Aviso social')).toBeVisible()
    await expect(dialog.getByText('Aviso del sistema')).toBeHidden()

    await dialog.getByRole('button', { name: 'Todas', exact: true }).click()
    await expect(dialog.getByText('Aviso del sistema')).toBeVisible()
    await dialog.getByRole('button', { name: 'Cerrar' }).click()

    await page.goto('/settings/notifications')
    await expect(
      page.getByRole('heading', { name: 'Notificaciones', exact: true }),
    ).toBeVisible()

    const socialToggle = page.getByRole('checkbox', { name: /^Social/ })
    await expect(socialToggle).toBeChecked()
    await socialToggle.uncheck()
    await page.getByRole('button', { name: 'Guardar preferencias' }).click()
    await expect(
      page.getByText('Listo. Tus preferencias quedaron guardadas.'),
    ).toBeVisible()

    await expect
      .poll(async () =>
        fetch(
          `${serviceConfig().baseUrl}/rest/v1/notification_preferences?select=notify_social&user_id=eq.${userId}`,
          { headers: serviceConfig().headers },
        )
          .then((response) => response.json())
          .then((rows: Array<{ notify_social: boolean }>) => rows[0]?.notify_social),
      )
      .toBe(false)

    await page.goto('/map')
    await expect(bell(page, 1)).toBeVisible({ timeout: 20_000 })
    await bell(page, 1).click()

    const filteredDialog = page.getByRole('dialog', { name: 'Avisos' })
    await expect(filteredDialog.getByText('Aviso del sistema')).toBeVisible()
    await expect(filteredDialog.getByText('Aviso social')).toBeHidden()
    await expect(
      filteredDialog.getByRole('button', { name: 'Social', exact: true }),
    ).toHaveCount(0)

    expect(await getNotifications(userId)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: systemId, category: 'system' }),
        expect.objectContaining({ id: socialId, category: 'social' }),
      ]),
    )
  } finally {
    await deleteUser(userId)
  }
})

test('push: respeta silencio, categoría y interruptor general', async () => {
  test.setTimeout(120_000)
  const email = `notifications-push-${Date.now()}@nortia.local`
  const userId = await createConfirmedUser(email, PASSWORD)

  try {
    await setPreferences(userId, {
      push_enabled: true,
      notify_traffic: true,
      quiet_hours_enabled: true,
      quiet_hours_timezone: 'UTC',
      quiet_hours_start: '00:00',
      quiet_hours_end: '23:59',
    })

    const quietId = await insertNotification(userId, {
      category: 'traffic',
      title_es: 'Aviso con silencio',
      title_en: 'Quiet notice',
    })
    const quiet = await callSendPush(quietId)
    expect(quiet.status).toBe(200)
    expect(quiet.body.blocked).toBe('quiet_hours')

    await setPreferences(userId, {
      quiet_hours_enabled: false,
      notify_social: false,
    })
    const socialId = await insertNotification(userId, {
      category: 'social',
      title_es: 'Aviso social bloqueado',
      title_en: 'Blocked social notice',
    })
    const social = await callSendPush(socialId)
    expect(social.status).toBe(200)
    expect(social.body.blocked).toBe('category_disabled')

    await setPreferences(userId, { notify_social: true, push_enabled: false })
    const disabledId = await insertNotification(userId)
    const disabled = await callSendPush(disabledId)
    expect(disabled.status).toBe(200)
    expect(disabled.body.blocked).toBe('push_disabled')
  } finally {
    await deleteUser(userId)
  }
})
