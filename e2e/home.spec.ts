import { expect, test } from '@playwright/test'

test('la pantalla inicial muestra el mapa y el crédito de OpenStreetMap', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto('/')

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
  expect(errors).toEqual([])
})
