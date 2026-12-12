import { expect, test, type Page } from '@playwright/test'
import {
  createConfirmedUser,
  deleteUser,
  getLegalAcceptances,
  readEnv,
} from './helpers'

const PASSWORD = 'Nortia-local-2026'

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

async function insertLegalDocument(overrides: Record<string, unknown>) {
  const { baseUrl, headers } = serviceConfig()
  const response = await fetch(
    `${baseUrl}/rest/v1/legal_documents?select=*`,
    {
      method: 'POST',
      headers: { ...headers, Prefer: 'return=representation' },
      body: JSON.stringify({
        type: 'terms',
        version: `e2e-${Date.now()}`,
        title_es: 'Documento de prueba',
        title_en: 'Test document',
        content_es: '# Documento de prueba',
        content_en: '# Test document',
        is_active: false,
        requires_reacceptance: false,
        ...overrides,
      }),
    },
  )
  if (!response.ok) {
    throw new Error(`No pude crear el documento legal: ${response.status}`)
  }
  const rows = (await response.json()) as Array<Record<string, unknown>>
  return rows[0]
}

async function deleteLegalDocument(id: string) {
  const { baseUrl, headers } = serviceConfig()
  await fetch(`${baseUrl}/rest/v1/legal_documents?id=eq.${id}`, {
    method: 'DELETE',
    headers: { ...headers, Prefer: 'return=minimal' },
  })
}

async function seedTermsId(): Promise<string> {
  const { baseUrl, headers } = serviceConfig()
  const response = await fetch(
    `${baseUrl}/rest/v1/legal_documents?type=eq.terms&is_active=eq.true&select=id,version&order=effective_at.desc&limit=1`,
    { headers },
  )
  const rows = (await response.json()) as Array<{ id: string }>
  if (!rows[0]?.id) throw new Error('No hay términos vigentes')
  return rows[0].id
}

async function insertAcceptance(userId: string, documentId: string) {
  const { baseUrl, headers } = serviceConfig()
  const response = await fetch(
    `${baseUrl}/rest/v1/legal_acceptances?on_conflict=user_id,document_id`,
    {
      method: 'POST',
      headers: {
        ...headers,
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        user_id: userId,
        document_id: documentId,
        ip_hash: 'a'.repeat(64),
        user_agent: 'e2e-legal',
      }),
    },
  )
  if (!response.ok) {
    throw new Error(`No pude guardar la aceptación legal: ${response.status}`)
  }
}

test('legal: página Markdown con historial de versiones', async ({ page }) => {
  test.setTimeout(120_000)
  const stamp = Date.now()
  const extra = await insertLegalDocument({
    version: `0.9-${stamp}`,
    title_es: 'Términos anteriores de prueba',
    title_en: 'Previous test terms',
    content_es: '# Términos anteriores\n\nTexto antiguo de prueba.',
    content_en: '# Previous terms\n\nOld test text.',
    is_active: false,
  })

  try {
    await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
    await page.goto('/legal/terms')

    await expect(
      page.getByRole('heading', { name: 'Legal', exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { name: 'Términos del servicio' }).first(),
    ).toBeVisible()
    await expect(
      page.getByText('Al crear una cuenta o usar la aplicación aceptas estos términos.'),
    ).toBeVisible()

    await page.getByLabel('Versión').selectOption(String(extra.id))
    await expect(page).toHaveURL(new RegExp(`version=${extra.id}`))
    await expect(
      page.getByRole('heading', { name: 'Términos anteriores de prueba' }),
    ).toBeVisible()
    await expect(page.getByText('Texto antiguo de prueba.')).toBeVisible()

    await page.getByRole('link', { name: 'Privacidad', exact: true }).click()
    await expect(page).toHaveURL(/\/legal\/privacy(\?.*)?$/)
    await expect(
      page.getByRole('heading', { name: 'Política de privacidad' }).first(),
    ).toBeVisible()

    await page.getByRole('link', { name: 'Aviso legal', exact: true }).click()
    await expect(page).toHaveURL(/\/legal\/legal-notice(\?.*)?$/)
    await expect(
      page.getByRole('heading', { name: 'Aviso legal' }).first(),
    ).toBeVisible()
  } finally {
    await deleteLegalDocument(String(extra.id))
  }
})

test('legal: el modal bloquea y aceptar conserva la fila anterior', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const email = `legal-reaccept-${Date.now()}@nortia.local`
  const userId = await createConfirmedUser(email, PASSWORD)
  const termsId = await seedTermsId()
  const newTerms = await insertLegalDocument({
    version: `2.0-${Date.now()}`,
    title_es: 'Términos nuevos de prueba',
    title_en: 'New test terms',
    content_es: '# Términos nuevos\n\nAcepta esta versión.',
    content_en: '# New terms\n\nAccept this version.',
    is_active: false,
    requires_reacceptance: true,
  })

  const mockDocument = {
    ...newTerms,
    is_active: true,
    requires_reacceptance: true,
  }

  await page.route('**/rest/v1/legal_documents?**', async (route) => {
    const url = decodeURIComponent(route.request().url())
    if (
      url.includes('is_active=eq.true') &&
      url.includes('requires_reacceptance=eq.true')
    ) {
      await route.fulfill({ json: [mockDocument] })
      return
    }
    await route.continue()
  })

  await page.route('**/functions/v1/accept-legal', async (route) => {
    await insertAcceptance(userId, String(newTerms.id))
    await route.fulfill({ json: { accepted: [newTerms.id] } })
  })

  try {
    await login(page, email)

    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toBeVisible({ timeout: 20_000 })
    await expect(
      dialog.getByRole('heading', { name: 'Revisa los documentos legales' }),
    ).toBeVisible()
    await expect(
      dialog.getByRole('link', { name: 'Términos nuevos de prueba' }),
    ).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(dialog).toBeVisible()

    await dialog
      .getByRole('checkbox', { name: 'He leído y acepto los documentos nuevos.' })
      .check()
    await dialog
      .getByRole('button', { name: 'Aceptar y continuar' })
      .click()

    await expect(dialog).toBeHidden({ timeout: 20_000 })

    await expect
      .poll(async () => (await getLegalAcceptances(userId)).length, {
        timeout: 20_000,
      })
      .toBeGreaterThanOrEqual(2)

    const acceptances = await getLegalAcceptances(userId)
    expect(
      acceptances.some((row) => row.document_id === termsId),
    ).toBe(true)
    expect(
      acceptances.some((row) => row.document_id === newTerms.id),
    ).toBe(true)
  } finally {
    await deleteUser(userId)
    await deleteLegalDocument(String(newTerms.id))
  }
})
