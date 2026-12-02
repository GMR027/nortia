import { expect, test } from '@playwright/test'

test('el panel también cambia de idioma sin recargar', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('nortia.locale', 'es')
  })

  await page.goto('http://localhost:5174/')
  await expect(
    page.getByRole('heading', { name: 'El panel está tomando forma' }),
  ).toBeVisible()

  await page.getByRole('combobox').selectOption('en')
  await expect(
    page.getByRole('heading', { name: 'The panel is taking shape' }),
  ).toBeVisible()
  await expect(page.getByText('Nortia · administration')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page).toHaveTitle('Nortia · Admin')

  await page.getByRole('combobox').selectOption('es')
  await expect(
    page.getByRole('heading', { name: 'El panel está tomando forma' }),
  ).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(page).toHaveTitle('Nortia · Panel')
})
