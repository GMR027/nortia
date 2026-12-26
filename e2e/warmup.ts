import { chromium, expect } from '@playwright/test'

/**
 * En frío, Vite prepara dependencias al recibir la primera visita y recarga la
 * página. En GitHub eso dejaba en blanco las primeras pruebas, así que aquí
 * abrimos la web y el panel una vez y esperamos a que respondan.
 */
export default async function warmup() {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.addInitScript(() => localStorage.setItem('nortia.locale', 'es'))

    for (const [url, button] of [
      ['http://localhost:5173/map', 'Guardar lugar'],
      ['http://localhost:5174', 'Entrar'],
    ]) {
      await expect(async () => {
        await page.goto(url)
        await expect(
          page.getByRole('button', { name: button, exact: true }),
        ).toBeVisible({ timeout: 15_000 })
        // La recarga llega un poco después de dibujar.
        await page.waitForTimeout(3_000)
        await expect(
          page.getByRole('button', { name: button, exact: true }),
        ).toBeVisible({ timeout: 5_000 })
      }).toPass({ timeout: 120_000 })
    }
  } finally {
    await browser.close()
  }
}
