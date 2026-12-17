import { expect, test } from './fixtures'

const LOCALE_STORAGE_KEY = 'nortia.locale'

test('la primera visita pide idioma y muestra el mapa con créditos en el menú', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Elige tu idioma' })).toBeVisible()
  await page.getByRole('button', { name: 'Español' }).click()

  await expect(
    page.getByRole('heading', { name: 'Nortia está despegando 🚀' }),
  ).toBeVisible()
  await expect(page.getByText('La Paz, Baja California Sur')).toBeVisible()

  await expect(
    page.getByRole('link', { name: '© OpenStreetMap contributors' }),
  ).toHaveCount(0)

  await page.getByRole('button', { name: 'Créditos' }).click()
  const credits = page.getByRole('dialog')
  const credit = credits.getByRole('link', {
    name: 'Datos del mapa: OpenStreetMap',
  })
  await expect(credit).toBeVisible()
  await expect(credit).toHaveAttribute(
    'href',
    'https://www.openstreetmap.org/copyright',
  )
  await credits.getByRole('button', { name: 'Volver al mapa' }).click()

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
    page.getByRole('heading', { name: 'Nortia está despegando 🚀' }),
  ).toBeVisible()

  await page.getByRole('combobox').first().selectOption('en')
  await expect(
    page.getByRole('heading', { name: 'Nortia is taking off 🚀' }),
  ).toBeVisible()
  await expect(page.getByText('Nortia · test map')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  await page.getByRole('combobox').first().selectOption('es')
  await expect(
    page.getByRole('heading', { name: 'Nortia está despegando 🚀' }),
  ).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
})
