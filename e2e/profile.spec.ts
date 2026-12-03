import { expect, test } from '@playwright/test'
import {
  clearMailFor,
  createConfirmedUser,
  deleteUser,
  getProfile,
} from './helpers'

const PASSWORD = 'Nortia-local-2026'
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

test('perfil: nombre, usuario único, avatar 400×400 e idioma', async ({ page }) => {
  test.setTimeout(120_000)
  const stamp = Date.now()
  const email = `profile-${stamp}@nortia.local`
  const otherEmail = `profile-other-${stamp}@nortia.local`
  const takenUsername = `ocupado_${stamp}`
  let userId: string | null = null
  let otherUserId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    otherUserId = await createConfirmedUser(otherEmail, PASSWORD, takenUsername)

    await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
    await page.goto('/login')
    await page.getByLabel('Correo electrónico').fill(email)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })

    await page.goto('/settings/profile')
    await expect(page.getByRole('heading', { name: 'Tu perfil' })).toBeVisible()

    await page.getByLabel('Nombre').fill('Edgar Prueba')
    await page.getByLabel('Usuario').fill(takenUsername)
    await page.getByRole('button', { name: 'Guardar cambios' }).click()
    await expect(page.getByText('Ese usuario ya está ocupado. Prueba otro.')).toBeVisible()

    const username = `edgar_${stamp}`
    await page.getByLabel('Usuario').fill(username)
    await page.locator('#avatar-input').setInputFiles({
      name: 'avatar.png',
      mimeType: 'image/png',
      buffer: PNG_1X1,
    })
    await expect(page.locator('img[alt="Foto de perfil"]')).toBeVisible()

    await page.getByRole('button', { name: 'Guardar cambios' }).click()
    await expect(page.getByText('Listo. Tu perfil quedó actualizado.')).toBeVisible()

    const avatar = page.locator('img[alt="Foto de perfil"]')
    await expect(avatar).toBeVisible()
    await expect
      .poll(async () =>
        avatar.evaluate((image) => ({
          width: (image as HTMLImageElement).naturalWidth,
          height: (image as HTMLImageElement).naturalHeight,
        })),
      )
      .toEqual({ width: 400, height: 400 })

    const profile = await getProfile(userId)
    expect(profile?.display_name).toBe('Edgar Prueba')
    expect(profile?.username).toBe(username)
    expect(profile?.avatar_url).toContain(`/avatars/${userId}/avatar.jpg`)

    await page.getByLabel('Idioma').selectOption('en')
    await page.getByRole('button', { name: 'Guardar cambios' }).click()
    await expect(page.getByRole('heading', { name: 'Your profile' })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')

    expect(otherUserId).not.toBe(userId)
    expect(await getProfile(otherUserId)).toMatchObject({ username: takenUsername })
  } finally {
    if (userId) await deleteUser(userId)
    if (otherUserId) await deleteUser(otherUserId)
    await clearMailFor(email)
    await clearMailFor(otherEmail)
  }
})
