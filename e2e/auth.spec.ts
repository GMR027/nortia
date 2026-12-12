import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from './fixtures'
import { findUserByEmail, getLegalAcceptances } from './helpers'

const MAILHOG_URL = 'http://localhost:8025'
const EMAIL_DOMAIN = 'nortia.local'

type MailhogAddress = { Mailbox?: string; Domain?: string }
type MailhogMessage = {
  ID: string
  To?: MailhogAddress[]
  Content?: { Body?: string }
}

function readEnv(): Record<string, string> {
  try {
    const raw = readFileSync(resolve(process.cwd(), '.env'), 'utf8')
    const entries: Array<[string, string]> = []

    for (const line of raw.split(/\r?\n/)) {
      const match = /^([A-Z0-9_]+)=(.*)$/.exec(line)
      if (!match) continue
      entries.push([match[1], match[2].replace(/^["']|["']$/g, '')])
    }

    return Object.fromEntries(entries)
  } catch {
    return {}
  }
}

function decodeQuotedPrintable(value: string): string {
  return value
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9a-f]{2})/gi, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
    .replace(/&amp;/g, '&')
}

async function getMessages(): Promise<MailhogMessage[]> {
  const response = await fetch(`${MAILHOG_URL}/api/v2/messages`)
  if (!response.ok) return []
  const data = (await response.json()) as { items?: MailhogMessage[] }
  return data.items ?? []
}

async function waitForVerificationLink(email: string, timeoutMs = 20_000): Promise<string> {
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    for (const message of await getMessages()) {
      const recipients = (message.To ?? []).map((address) =>
        `${address.Mailbox ?? ''}@${address.Domain ?? ''}`.toLowerCase(),
      )

      if (!recipients.includes(email.toLowerCase())) continue

      const body = decodeQuotedPrintable(message.Content?.Body ?? '')
      const link = /href="([^"]+)"/.exec(body)?.[1]

      if (link?.includes('/verify?')) return link
    }

    await new Promise((done) => setTimeout(done, 500))
  }

  throw new Error(`No llegó el correo de verificación para ${email}`)
}

async function cleanup(email: string): Promise<void> {
  const env = readEnv()
  const baseUrl = env.SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY

  try {
    if (baseUrl && serviceKey) {
      const headers = {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      }
      const response = await fetch(
        `${baseUrl}/auth/v1/admin/users?page=1&per_page=1000`,
        { headers },
      )

      if (response.ok) {
        const data = (await response.json()) as {
          users?: Array<{ id: string; email?: string }>
        }
        const user = (data.users ?? []).find((item) => item.email === email)

        if (user) {
          await fetch(`${baseUrl}/auth/v1/admin/users/${user.id}`, {
            method: 'DELETE',
            headers,
          })
        }
      }
    }
  } catch {
    // La limpieza es best-effort: no debe ocultar el resultado de la prueba.
  }

  try {
    for (const message of await getMessages()) {
      const recipients = (message.To ?? []).map((address) =>
        `${address.Mailbox ?? ''}@${address.Domain ?? ''}`.toLowerCase(),
      )

      if (recipients.includes(email.toLowerCase())) {
        await fetch(`${MAILHOG_URL}/api/v1/messages/${message.ID}`, {
          method: 'DELETE',
        })
      }
    }
  } catch {
    // Mailhog puede estar apagado; la prueba principal ya terminó.
  }
}

test('un invitado ve el mapa y recibe el aviso para crear cuenta', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('nortia.locale', 'es')
  })

  await page.goto('/map')
  await expect(
    page.getByRole('heading', { name: 'Nortia está despegando 🚀' }),
  ).toBeVisible()
  await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Crear cuenta' })).toBeVisible()

  await page.getByRole('button', { name: 'Guardar lugar' }).click()
  const dialog = page.getByRole('dialog')
  await expect(
    dialog.getByRole('heading', { name: 'Crea una cuenta gratis' }),
  ).toBeVisible()
  await expect(dialog.getByRole('link', { name: 'Crear cuenta' })).toBeVisible()

  await dialog.getByRole('button', { name: 'Seguir explorando' }).click()
  await expect(
    page.getByRole('heading', { name: 'Crea una cuenta gratis' }),
  ).toBeHidden()
})

test('registro completo: verificación, onboarding y mapa', async ({ page }) => {
  test.setTimeout(120_000)

  const email = `e2e-${Date.now()}@${EMAIL_DOMAIN}`
  const password = 'Nortia-local-2026'

  try {
    await page.addInitScript(() => {
      localStorage.setItem('nortia.locale', 'es')
    })

    await page.goto('/register')
    await expect(page.getByRole('heading', { name: 'Crea tu cuenta' })).toBeVisible()

    await page.getByLabel('Correo electrónico').fill(email)
    await page.getByLabel('Contraseña', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Crear cuenta' }).click()

    await expect(
      page.getByText(
        'Marca la casilla para aceptar los términos y la privacidad.',
      ),
    ).toBeVisible()
    await expect(page).toHaveURL(/\/register$/)

    await page
      .getByRole('checkbox', { name: /He leído y acepto/ })
      .check()
    await page.getByRole('button', { name: 'Crear cuenta' }).click()

    await expect(page).toHaveURL(/\/verify\?email=/)
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible()

    const userId = await findUserByEmail(email)
    expect(userId).not.toBeNull()
    const acceptances = await getLegalAcceptances(userId as string)
    expect(acceptances.length).toBeGreaterThanOrEqual(2)
    expect(
      acceptances.every((acceptance) =>
        /^[0-9a-f]{64}$/.test(acceptance.ip_hash ?? ''),
      ),
    ).toBe(true)

    const verificationLink = await waitForVerificationLink(email)
    await page.goto(verificationLink)

    await expect(page).toHaveURL(/\/onboarding$/, { timeout: 30_000 })
    await expect(page.getByRole('heading', { name: 'Bienvenido a Nortia' })).toBeVisible()

    await page.getByRole('button', { name: 'Empezar' }).click()
    await expect(
      page.getByRole('heading', { name: '¿En qué idioma hablamos?' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Continuar' }).click()

    await expect(
      page.getByRole('heading', { name: '¿Te ayudo a ubicarte?' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Ahora no' }).click()

    await expect(
      page.getByRole('heading', { name: '¿Cómo quieres que se vea el mapa?' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Continuar' }).click()

    await expect(page.getByRole('heading', { name: 'Todo listo' })).toBeVisible()
    await page.getByRole('button', { name: 'Ir al mapa' }).click()

    await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })
    await expect(
      page.getByRole('heading', { name: 'Nortia está despegando 🚀' }),
    ).toBeVisible()
    await expect(page.getByText(/^Hola,/)).toBeVisible()

    await page.getByRole('button', { name: 'Guardar lugar' }).click()
    await expect(page).toHaveURL(/\/places\/new/, { timeout: 30_000 })
    await expect(
      page.getByRole('heading', { level: 1, name: 'Nuevo lugar' }),
    ).toBeVisible()

    await page.goto('/map')
    await page.getByRole('button', { name: 'Salir' }).click()
    await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible()

    await page.goto('/register')
    await page.getByLabel('Correo electrónico').fill(email)
    await page.getByLabel('Contraseña', { exact: true }).fill(password)
    await page
      .getByRole('checkbox', { name: /He leído y acepto/ })
      .check()
    await page.getByRole('button', { name: 'Crear cuenta' }).click()

    await expect(
      page.getByRole('heading', { name: 'Ese correo ya tiene cuenta' }),
    ).toBeVisible()
    await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Recuperar contraseña' })).toBeVisible()

    await page.getByRole('link', { name: 'Recuperar contraseña' }).click()
    await expect(page).toHaveURL(/\/forgot-password\?email=/)
    await expect(
      page.getByRole('heading', { name: 'Recupera tu contraseña' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Enviar enlace' }).click()
    await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible()
  } finally {
    await cleanup(email)
  }
})
