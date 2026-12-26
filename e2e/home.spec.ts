import { expect, test } from './fixtures'

const LOCALE_STORAGE_KEY = 'nortia.locale'

/** En CI las pruebas de invitado corren sin Supabase: sus cortes son esperados. */
const MISSING_BACKEND = process.env.E2E_MISSING_BACKEND

test('la primera visita pide idioma y muestra el mapa', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() !== 'error') return
    if (MISSING_BACKEND && message.location().url.startsWith(MISSING_BACKEND)) return
    errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Elige tu idioma' })).toBeVisible()
  await page.getByRole('button', { name: 'Español' }).click()

  await expect(
    page.getByRole('button', { name: 'Guardar lugar' }),
  ).toBeVisible()
  await expect(page.getByText('Nortia').first()).toBeVisible()
  await expect(
    page.getByRole('link', { name: '© OpenStreetMap contributors' }),
  ).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Créditos' })).toHaveCount(0)

  await expect(page.locator('.maplibregl-canvas')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  expect(errors).toEqual([])
})

test('cambia entre español e inglés sin recargar', async ({ page }) => {
  await page.addInitScript((key) => {
    localStorage.setItem(key, 'es')
  }, LOCALE_STORAGE_KEY)

  await page.goto('/')
  await expect(
    page.getByRole('button', { name: 'Guardar lugar' }),
  ).toBeVisible()

  await page.getByRole('combobox').first().selectOption('en')
  await expect(page.getByRole('button', { name: 'Save place' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  await page.getByRole('combobox').first().selectOption('es')
  await expect(
    page.getByRole('button', { name: 'Guardar lugar' }),
  ).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
})

test('inicio: un fallo al dibujar ofrece recuperarse en vez de quedar en blanco', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))
  await page.route('**/rest/v1/rpc/report_client_error', (route) =>
    route.fulfill({ status: 204, body: '' }),
  )
  let broken = true
  await page.route('**/map/LocateButton.tsx*', (route) =>
    broken
      ? route.fulfill({
          contentType: 'application/javascript',
          body: `export function LocateButton() { throw new Error('fallo de prueba') }`,
        })
      : route.continue(),
  )

  await page.goto('/map')
  await expect(page.getByTestId('error-screen')).toContainText(
    'Algo falló en esta pantalla',
  )
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByTestId('error-screen')).toBeVisible()

  broken = false
  await page.getByRole('link', { name: 'Volver al mapa' }).click()
  await expect(page.getByRole('button', { name: 'Ruta' })).toBeVisible()
  await expect(page.getByTestId('error-screen')).toHaveCount(0)
})
