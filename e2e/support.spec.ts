import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import {
  createConfirmedUser,
  deleteUser,
  promoteAdmin,
  readEnv,
} from './helpers'

const PASSWORD = 'Nortia-local-2026'
const WEB_URL = 'http://localhost:5173'
const ADMIN_URL = 'http://localhost:5174'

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

async function safeServiceDelete(path: string) {
  try {
    await serviceJson(path, {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' },
    })
  } catch {
    // La limpieza no debe tapar el resultado de la prueba.
  }
}

async function loginWeb(page: Page, email: string) {
  await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
  await page.goto(`${WEB_URL}/login`)
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/\/map$/, { timeout: 30_000 })
}

async function loginAdmin(page: Page, email: string) {
  await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
  await page.goto(`${ADMIN_URL}/login`)
  await page.getByLabel('Correo electrónico').fill(email)
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL(/\/overview$/, { timeout: 30_000 })
}

test('soporte: adjunto, ticket visible en admin, respuesta y aviso al resolver', async ({
  page,
}) => {
  test.setTimeout(180_000)
  const stamp = Date.now()
  const userEmail = `support-user-${stamp}@nortia.local`
  const adminEmail = `support-admin-${stamp}@nortia.local`
  const subject = `No puedo abrir el mapa ${stamp}`
  const message = 'Al pulsar en el mapa no carga. Adjunto una captura.'
  const reply = 'Estamos revisando el caso. Gracias por el detalle.'
  let userId: string | null = null
  let adminId: string | null = null
  let ticketId: string | null = null
  let attachmentPath: string | null = null
  let ticketNumber: number | null = null

  try {
    userId = await createConfirmedUser(userEmail, PASSWORD)
    adminId = await createConfirmedUser(adminEmail, PASSWORD)
    await promoteAdmin(adminId, 'super_admin')

    await loginWeb(page, userEmail)
    await page.goto(`${WEB_URL}/support`)
    await page.getByLabel('Asunto').fill(subject)
    await page.getByLabel('Categoría').selectOption('bug')
    await page.getByLabel('Mensaje').fill(message)
    await page.locator('input[type="file"]').setInputFiles({
      name: 'captura.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('captura de prueba'),
    })
    await expect(page.getByText('captura.txt')).toBeVisible()
    await page.getByRole('button', { name: 'Enviar mensaje' }).click()

    await expect(page.getByRole('heading', { name: 'Mensaje enviado' })).toBeVisible({
      timeout: 30_000,
    })
    const created = await serviceJson<
      Array<{
        id: string
        ticket_number: number
        attachment_path: string
        status: string
      }>
    >(
      `support_tickets?user_id=eq.${userId}&subject=eq.${encodeURIComponent(subject)}&select=id,ticket_number,attachment_path,status`,
    )
    expect(created).toHaveLength(1)
    ticketId = created[0].id
    ticketNumber = created[0].ticket_number
    attachmentPath = created[0].attachment_path
    expect(created[0].status).toBe('open')
    expect(attachmentPath).toBeTruthy()
    await expect(
      page.getByText(`#${String(ticketNumber).padStart(6, '0')}`),
    ).toBeVisible()

    const { baseUrl, headers } = serviceConfig()
    const fileResponse = await fetch(
      `${baseUrl}/storage/v1/object/_support/${attachmentPath}`,
      { headers },
    )
    expect(fileResponse.ok).toBe(true)

    const adminPage = await page.context().newPage()
    await loginAdmin(adminPage, adminEmail)
    await adminPage.getByRole('link', { name: 'Tickets', exact: true }).click()
    await adminPage.getByLabel('Buscar').fill(subject)
    const row = adminPage.getByRole('row', { name: new RegExp(subject) })
    await expect(row).toBeVisible()
    await expect(row.getByText(`#${String(ticketNumber).padStart(6, '0')}`)).toBeVisible()
    await row.getByRole('button', { name: 'Abrir' }).click()

    const dialog = adminPage.getByRole('dialog')
    await expect(dialog.getByText('captura.txt')).toBeVisible()
    await dialog.getByLabel('Respuesta al usuario').fill(reply)
    await dialog.getByRole('button', { name: 'Enviar respuesta' }).click()
    await expect(
      adminPage.getByText('Respuesta enviada; el ticket está en curso.'),
    ).toBeVisible()

    await dialog.getByLabel('Estado').selectOption('resolved')
    await dialog.getByRole('button', { name: 'Guardar estado' }).click()
    await expect(adminPage.getByText('Estado actualizado.')).toBeVisible()

    await page.reload()
    await expect(page).toHaveURL(/\/support$/)
    await expect(page.getByText('Mensaje enviado')).toHaveCount(0)
    await page.goto(`${WEB_URL}/support/tickets`)
    await expect(page.getByText(subject)).toBeVisible()
    await expect(page.getByText('Resuelto')).toBeVisible()
    await page.getByRole('button', { name: new RegExp(subject) }).click()
    const thread = page.getByRole('list', { name: 'Conversación' })
    await expect(thread.getByText(message)).toBeVisible()
    await expect(thread.getByText(reply)).toBeVisible()
    await expect(page.getByText('captura.txt')).toBeVisible()

    const notifications = await serviceJson<
      Array<{ type: string; link_url: string; title_es: string }>
    >(
      `notifications?user_id=eq.${userId}&data->>ticket_id=eq.${ticketId}&select=type,link_url,title_es`,
    )
    expect(
      notifications.some(
        (notice) =>
          notice.type === 'support' &&
          notice.link_url.includes(`/support/tickets?ticket=${ticketId}`),
      ),
    ).toBe(true)
    await adminPage.close()
  } finally {
    if (ticketId) await safeServiceDelete(`support_tickets?id=eq.${ticketId}`)
    if (attachmentPath) {
      try {
        const { baseUrl, headers } = serviceConfig()
        await fetch(`${baseUrl}/storage/v1/object/_support/${attachmentPath}`, {
          method: 'DELETE',
          headers,
        })
      } catch {
        // Limpieza best-effort.
      }
    }
    if (userId) await deleteUser(userId)
    if (adminId) await deleteUser(adminId)
  }
})

test('soporte: el admin recibe y contesta mensajes dentro de la app', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000)
  const stamp = Date.now()
  const subject = `Duda con las rutas ${stamp}`
  let userId: string | null = null
  let adminId: string | null = null
  const adminContext = await browser.newContext()

  try {
    const userEmail = `chat-user-${stamp}@nortia.local`
    const adminEmail = `chat-admin-${stamp}@nortia.local`
    userId = await createConfirmedUser(userEmail, PASSWORD)
    adminId = await createConfirmedUser(adminEmail, PASSWORD)
    await promoteAdmin(adminId, 'admin')

    await loginWeb(page, userEmail)
    await page.goto(`${WEB_URL}/support`)
    await page.getByLabel('Asunto').fill(subject)
    await page.getByLabel('Mensaje').fill('¿Puedo evitar los peajes?')
    await page.getByRole('button', { name: 'Enviar mensaje' }).click()
    await expect(
      page.getByRole('heading', { name: 'Mensaje enviado' }),
    ).toBeVisible({ timeout: 30_000 })

    // Una cuenta normal no entra en la bandeja del equipo.
    await page.goto(`${WEB_URL}/support/inbox`)
    await expect(page).toHaveURL(/\/support\/tickets$/)
    await page.getByRole('button', { name: new RegExp(subject) }).click()
    const userThread = page.getByRole('list', { name: 'Conversación' })
    await expect(userThread.getByText('¿Puedo evitar los peajes?')).toBeVisible()

    const adminPage = await adminContext.newPage()
    await loginWeb(adminPage, adminEmail)
    await adminPage.goto(`${WEB_URL}/support/inbox`)
    const row = adminPage.getByRole('button', { name: new RegExp(subject) })
    await expect(row).toContainText('Nuevo')
    await row.click()
    const adminThread = adminPage.getByRole('list', { name: 'Conversación' })
    await expect(adminThread.getByText('¿Puedo evitar los peajes?')).toBeVisible()
    await adminPage.getByLabel('Escribe un mensaje').fill('Sí, en las opciones de ruta.')
    await adminPage.getByRole('button', { name: 'Enviar', exact: true }).click()
    await expect(adminThread.getByText('Sí, en las opciones de ruta.')).toBeVisible()

    // Llega sin recargar. El margen es menor que la consulta de respaldo (30 s).
    await expect(userThread.getByText('Sí, en las opciones de ruta.')).toBeVisible({
      timeout: 12_000,
    })
    await page.getByLabel('Escribe un mensaje').fill('¡Gracias!')
    await page.getByRole('button', { name: 'Enviar', exact: true }).click()
    await expect(adminThread.getByText('¡Gracias!')).toBeVisible({ timeout: 12_000 })
  } finally {
    await adminContext.close()
    if (userId) await safeServiceDelete(`support_tickets?user_id=eq.${userId}`)
    if (userId) await deleteUser(userId)
    if (adminId) await deleteUser(adminId)
  }
})
