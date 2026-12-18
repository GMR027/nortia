import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import {
  clearMailFor,
  createConfirmedUser,
  deleteUser,
  readEnv,
  totpCode,
  waitForEmailCode,
  waitForEmailLink,
} from './helpers'

const EMAIL_DOMAIN = 'nortia.local'
const PASSWORD = 'Nortia-local-2026'

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@${EMAIL_DOMAIN}`
}

async function signIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.goto('/login')
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
}

async function signOutFromMap(page: Page): Promise<void> {
  await page.goto('/map')
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible()
}

test('recuperación completa: enlace de Mailhog y nueva contraseña', async ({ page }) => {
  test.setTimeout(120_000)
  const email = uniqueEmail('recovery')
  const newPassword = 'Nortia-Nueva-2026'
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)

    await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
    await page.goto('/forgot-password')
    await page.getByLabel('Correo electrónico').fill(email)
    await page.getByRole('button', { name: 'Enviar enlace' }).click()
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible()

    const recoveryLink = await waitForEmailLink(email, { includes: 'type=recovery' })
    await page.goto(recoveryLink)
    await expect(page).toHaveURL(/\/reset-password/, { timeout: 30_000 })
    await expect(page.getByRole('heading', { name: 'Nueva contraseña' })).toBeVisible()

    await page.getByLabel('Contraseña', { exact: true }).fill(newPassword)
    await page.getByRole('button', { name: 'Guardar contraseña' }).click()
    await expect(page).toHaveURL(/\/login\?reset=1/, { timeout: 30_000 })
    await expect(page.getByText('Tu contraseña ya está actualizada.')).toBeVisible()

    await page.getByLabel('Correo electrónico').fill(email)
    await page.getByLabel('Contraseña', { exact: true }).fill(newPassword)
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })
    await expect(
      page.getByRole('button', { name: 'Guardar lugar' }),
    ).toBeVisible()
  } finally {
    if (userId) await deleteUser(userId)
    await clearMailFor(email)
  }
})

test('2FA por correo: activar, cerrar sesión y entrar con código', async ({ page }) => {
  test.setTimeout(120_000)
  const email = uniqueEmail('email-2fa')
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)

    await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
    await signIn(page, email)
    await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })

    await page.goto('/settings/security')
    const emailCard = page.locator('article').filter({ hasText: 'Código por correo' })
    await emailCard.getByRole('button', { name: 'Activar', exact: true }).click()

    await expect(page.getByRole('heading', { name: 'Activa el código por correo' })).toBeVisible()
    const setupCode = await waitForEmailCode(email)
    await page.getByLabel('Código de 6 dígitos').fill(setupCode)
    await page.getByRole('button', { name: 'Activar protección' }).click()
    await expect(page.getByText('Listo. El código por correo está activo.')).toBeVisible()
    await page.waitForTimeout(1_200)

    await signOutFromMap(page)
    await signIn(page, email)
    await expect(page).toHaveURL(/\/login\/2fa/, { timeout: 30_000 })
    await expect(page.getByRole('heading', { name: 'Confirma que eres tú' })).toBeVisible()

    const loginCode = await waitForEmailCode(email)
    await page.getByLabel('Código de 6 dígitos').fill(loginCode)
    await page.getByRole('button', { name: 'Verificar', exact: true }).click()
    await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })

    await page.goto('/settings/security')
    const activeEmailCard = page.locator('article').filter({ hasText: 'Código por correo' })
    await expect(activeEmailCard.getByText('Activa', { exact: true })).toBeVisible()
  } finally {
    if (userId) await deleteUser(userId)
    await clearMailFor(email)
  }
})

test('TOTP y código de respaldo: activar, entrar y gastar un código', async ({ page }) => {
  test.setTimeout(150_000)
  const email = uniqueEmail('totp-2fa')
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)

    await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
    await signIn(page, email)
    await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })

    await page.goto('/settings/security')
    const totpCard = page.locator('article').filter({ hasText: 'App de autenticación' })
    await totpCard.getByRole('button', { name: 'Activar', exact: true }).click()

    await expect(page.getByRole('heading', { name: 'Activa la app de autenticación' })).toBeVisible()
    const secret = (await page.locator('code').first().innerText()).trim()
    await page.getByLabel('Código de la app').fill(await totpCode(secret))
    await page.getByRole('button', { name: 'Activar protección' }).click()

    await expect(page.getByRole('heading', { name: 'Guarda tus códigos' })).toBeVisible()
    const backupCodes = await page.locator('code').allInnerTexts()
    expect(backupCodes).toHaveLength(8)
    await page.getByRole('button', { name: 'Ya guardé mis códigos' }).click()

    await signOutFromMap(page)
    await signIn(page, email)
    await expect(page).toHaveURL(/\/login\/2fa/, { timeout: 30_000 })
    await page.getByLabel('Código de 6 dígitos').fill(await totpCode(secret))
    await page.getByRole('button', { name: 'Verificar', exact: true }).click()
    await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })

    await signOutFromMap(page)
    await signIn(page, email)
    await expect(page).toHaveURL(/\/login\/2fa/, { timeout: 30_000 })
    await page.getByRole('button', { name: 'Usar un código de respaldo' }).click()
    await page.getByLabel('Código de respaldo').fill(backupCodes[0])
    await page.getByRole('button', { name: 'Usar código' }).click()
    await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })

    await page.goto('/settings/security')
    await expect(page.getByText('Te quedan 7 de 8.')).toBeVisible()

    const emailCard = page.locator('article').filter({ hasText: 'Código por correo' })
    await emailCard.getByRole('button', { name: 'Cambiar a correo' }).click()
    const switchDialog = page.getByRole('dialog')
    await expect(switchDialog.getByRole('heading', { name: 'Confirma con tu app' })).toBeVisible()
    await switchDialog.getByLabel('Código de la app').fill(await totpCode(secret))
    await switchDialog.getByRole('button', { name: 'Confirmar cambio' }).click()
    await expect(page.getByRole('heading', { name: 'Activa el código por correo' })).toBeVisible()
    await expect(
      page.locator('article').filter({ hasText: 'App de autenticación' }).getByText('Desactivada'),
    ).toBeVisible()

    const switchCode = await waitForEmailCode(email)
    await page.getByLabel('Código de 6 dígitos').fill(switchCode)
    await page.getByRole('button', { name: 'Activar protección' }).click()
    await expect(page.getByText('Listo. El código por correo está activo.')).toBeVisible()

    const activeEmailCard = page.locator('article').filter({ hasText: 'Código por correo' })
    await activeEmailCard.getByRole('button', { name: 'Desactivar', exact: true }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Desactivar', exact: true })
      .click()
    await expect(page.getByText('La protección en dos pasos quedó desactivada.')).toBeVisible()
    await expect(
      page.getByText('Te recomendamos activar la protección en dos pasos.'),
    ).toBeVisible()
  } finally {
    if (userId) await deleteUser(userId)
    await clearMailFor(email)
  }
})

test('sesiones: lista dispositivos y cierra todas invalidando refresh tokens', async ({
  browser,
}) => {
  test.setTimeout(120_000)
  const email = uniqueEmail('sessions')
  let userId: string | null = null
  const contextOne = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const contextTwo = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const pageOne = await contextOne.newPage()
  const pageTwo = await contextTwo.newPage()

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await pageOne.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
    await pageTwo.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))

    await signIn(pageOne, email)
    await expect(pageOne).toHaveURL(/\/map$/, { timeout: 30_000 })
    await signIn(pageTwo, email)
    await expect(pageTwo).toHaveURL(/\/map$/, { timeout: 30_000 })

    const storage = await pageTwo.evaluate(() => ({ ...localStorage }))
    const authKey = Object.keys(storage).find((key) => key.includes('-auth-token'))
    expect(authKey).toBeTruthy()
    const oldRefreshToken = JSON.parse(storage[authKey!]).refresh_token as string

    await pageOne.goto('/settings/security')
    await expect(pageOne.getByRole('heading', { name: 'Dispositivos conectados' })).toBeVisible()
    await expect(pageOne.getByTestId('security-sessions').locator('li')).toHaveCount(2)

    await pageOne.getByRole('button', { name: 'Cerrar todas las sesiones' }).click()
    await expect(
      pageOne.getByRole('heading', { name: '¿Cerrar todas las sesiones?' }),
    ).toBeVisible()
    await pageOne.getByRole('button', { name: 'Sí, cerrar todas' }).click()
    await expect(pageOne).toHaveURL(/\/login$/, { timeout: 30_000 })
    await expect(
      pageOne.getByText('Cerramos todas las sesiones. Entra de nuevo para continuar.'),
    ).toBeVisible()

    const env = readEnv()
    const baseUrl = env.SUPABASE_URL
    const anonKey = env.SUPABASE_ANON_KEY || env.ANON_KEY
    const response = await fetch(`${baseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: oldRefreshToken }),
    })

    expect(response.status).toBe(400)
  } finally {
    if (userId) await deleteUser(userId)
    await clearMailFor(email)
    await contextOne.close()
    await contextTwo.close()
  }
})
