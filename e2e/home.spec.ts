import { expect, test } from '@playwright/test'

const LOCALE_STORAGE_KEY = 'nortia.locale'

test('la primera visita pide idioma y muestra el mapa con el crédito', async ({ page }) => {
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

  const credit = page.getByRole('link', { name: '© OpenStreetMap contributors' })
  await expect(credit).toBeVisible()
  await expect(credit).toHaveAttribute(
    'href',
    'https://www.openstreetmap.org/copyright',
  )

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
