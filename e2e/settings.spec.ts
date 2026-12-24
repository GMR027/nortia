import { expect, test, type Page } from './fixtures'
import {
  createConfirmedUser,
  deleteUser,
  getProfileVisibility,
  getUserSettings,
  readEnv,
} from './helpers'

const PASSWORD = 'Nortia-local-2026'

type SeedResult = {
  placeId: string
  photoId: string
  downloadId: string
}

function serviceConfig() {
  const env = readEnv()
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SERVICE_ROLE_KEY
  return { baseUrl: env.SUPABASE_URL, key }
}

async function serviceInsert(
  table: string,
  row: Record<string, unknown>,
  select = 'id',
): Promise<Record<string, unknown>> {
  const { baseUrl, key } = serviceConfig()
  const response = await fetch(
    `${baseUrl}/rest/v1/${table}?select=${encodeURIComponent(select)}`,
    {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify(row),
    },
  )

  if (!response.ok) {
    throw new Error(`No pudimos preparar ${table}: ${response.status}`)
  }

  const rows = (await response.json()) as Array<Record<string, unknown>>
  return rows[0]
}

async function seedStorage(userId: string): Promise<SeedResult> {
  const place = await serviceInsert('saved_places', {
    user_id: userId,
    name: 'Lugar de almacenamiento',
    latitude: 24.14,
    longitude: -110.31,
  })

  const photo = await serviceInsert('photos', {
    user_id: userId,
    place_id: place.id,
    bucket_name: 'place-photos',
    object_path: `${userId}/storage-test.jpg`,
    mime_type: 'image/jpeg',
    size_bytes: 1024 * 1024,
    status: 'approved',
    visibility: 'private',
  })

  const { baseUrl, key } = serviceConfig()
  const regionResponse = await fetch(
    `${baseUrl}/rest/v1/offline_regions?select=id&is_active=eq.true&limit=1`,
    {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
    },
  )
  const regions = (await regionResponse.json()) as Array<{ id: string }>
  if (!regions[0]) throw new Error('No hay regiones offline para la prueba')

  const download = await serviceInsert('offline_downloads', {
    user_id: userId,
    region_id: regions[0].id,
    status: 'ready',
    progress_percent: 100,
    downloaded_bytes: 2 * 1024 * 1024,
    total_bytes: 2 * 1024 * 1024,
  })

  return {
    placeId: String(place.id),
    photoId: String(photo.id),
    downloadId: String(download.id),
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

const SECTIONS: Array<[string, string]> = [
  ['Perfil', 'Tu perfil'],
  ['Seguridad', 'Seguridad'],
  ['Notificaciones', 'Notificaciones'],
  ['Vista de maniobra', 'Vista de maniobra'],
  ['Marcador', 'Marcador'],
  ['Vehículo', 'Ajustes · Vehículo'],
  ['Mapa', 'Mapa'],
  ['Voz', 'Ajustes · Voz'],
  ['Sin conexión', 'Mapas sin conexión'],
  ['Rutas sin conexión', 'Rutas sin conexión'],
  ['Almacenamiento', 'Almacenamiento'],
  ['Rendimiento', 'Rendimiento'],
  ['Accesibilidad', 'Accesibilidad'],
  ['Privacidad', 'Privacidad y datos'],
  ['Legal', 'Legal'],
  ['Créditos', 'Créditos y atribuciones'],
  ['Acerca de', 'Acerca de Nortia'],
  ['Zona de peligro', 'Zona de peligro'],
]

test('ajustes: shell, todas las secciones y menú móvil', async ({ page }) => {
  test.setTimeout(240_000)
  const email = `settings-shell-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await login(page, email)

    await page.goto('/settings')
    await expect(page).toHaveURL(/\/settings\/profile$/)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Tu perfil' }),
    ).toBeVisible()

    const sidebar = page.getByRole('navigation', {
      name: 'Secciones de ajustes',
    })
    await expect(sidebar).toBeVisible()
    await expect(sidebar.getByRole('link')).toHaveCount(SECTIONS.length + 4)
    await expect(
      sidebar.getByRole('link', { name: 'Soporte', exact: true }),
    ).toHaveAttribute('href', '/support')
    await expect(
      sidebar.getByRole('link', { name: 'Mis lugares', exact: true }),
    ).toHaveAttribute('href', '/places')
    await expect(
      sidebar.getByRole('link', { name: 'Mis marcadores', exact: true }),
    ).toHaveAttribute('href', '/places/markers')
    await expect(
      sidebar.getByRole('link', { name: 'Recorridos', exact: true }),
    ).toHaveAttribute('href', '/tracks')

    for (const [linkName, heading] of SECTIONS) {
      await sidebar.getByRole('link', { name: linkName, exact: true }).click()
      await expect(
        page.getByRole('heading', { level: 1, name: heading }),
      ).toBeVisible({ timeout: 30_000 })
    }

    await page.goto('/settings/about')
    await expect(page.getByText('v0.1.0')).toBeVisible()
    await expect(page.getByText('Estable')).toBeVisible()
    await expect(page.getByRole('link', { name: /Novedades/ })).toHaveAttribute(
      'href',
      '/whats-new',
    )
    await expect(
      page.getByRole('link', { name: /Abrir soporte/ }),
    ).toHaveAttribute('href', '/support')

    await page.goto('/settings/legal')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Legal' }),
    ).toBeVisible()
    const legalMain = page.getByRole('main')
    for (const [name, href] of [
      ['Términos', '/legal/terms'],
      ['Privacidad', '/legal/privacy'],
      ['Cookies', '/legal/cookies'],
      ['Aviso legal', '/legal/legal-notice'],
    ]) {
      await expect(
        legalMain.getByRole('link', { name: new RegExp(name) }),
      ).toHaveAttribute('href', href)
    }

    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/settings/storage')
    await expect(sidebar).toBeHidden()

    const openButton = page.getByRole('button', {
      name: /menú de ajustes/,
    })
    await expect(openButton).toBeVisible()
    await openButton.click()
    await expect(openButton).toHaveAttribute('aria-expanded', 'true')

    const mobileNav = page
      .locator('#settings-mobile-nav')
      .getByRole('navigation', { name: 'Secciones de ajustes' })
    await expect(mobileNav).toBeVisible()
    await mobileNav.getByRole('link', { name: 'Perfil', exact: true }).click()
    await expect(page).toHaveURL(/\/settings\/profile$/)
    await expect(
      page.getByRole('button', { name: 'Abrir menú de ajustes' }),
    ).toHaveAttribute('aria-expanded', 'false')
  } finally {
    if (userId) await deleteUser(userId)
  }
})

test('ajustes: rendimiento, accesibilidad y privacidad persisten', async ({
  page,
}) => {
  test.setTimeout(180_000)
  const email = `settings-prefs-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await login(page, email)

    await page.goto('/settings/performance')
    const fast = page.getByRole('button', { name: /Modo rápido/ })
    await fast.click()
    await expect(
      page.getByText('Listo. El modo de rendimiento quedó guardado.'),
    ).toBeVisible()
    await expect(fast).toHaveAttribute('aria-pressed', 'true')

    await page.reload()
    await expect(
      page.getByRole('button', { name: /Modo rápido/ }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(await getUserSettings(userId, 'performance_mode')).toMatchObject({
      performance_mode: 'fast',
    })

    await page.goto('/settings/accessibility')
    const largeText = page.getByRole('checkbox', { name: /Texto más grande/ })
    const highContrast = page.getByRole('checkbox', { name: /Alto contraste/ })
    const reduceMotion = page.getByRole('checkbox', {
      name: /Reducir animaciones/,
    })

    await largeText.check()
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'large',
    )
    await highContrast.check()
    await expect(page.locator('html')).toHaveAttribute(
      'data-contrast',
      'high',
    )
    await reduceMotion.check()
    await expect(page.locator('html')).toHaveAttribute(
      'data-reduce-motion',
      'true',
    )

    await page.reload()
    await expect(largeText).toBeChecked()
    await expect(highContrast).toBeChecked()
    await expect(reduceMotion).toBeChecked()
    await expect(page.locator('html')).toHaveAttribute(
      'data-text-size',
      'large',
    )
    await expect(page.locator('html')).toHaveAttribute(
      'data-contrast',
      'high',
    )
    await expect(page.locator('html')).toHaveAttribute(
      'data-reduce-motion',
      'true',
    )
    expect(
      await getUserSettings(
        userId,
        'a11y_text_large,a11y_high_contrast,a11y_reduce_motion',
      ),
    ).toMatchObject({
      a11y_text_large: true,
      a11y_high_contrast: true,
      a11y_reduce_motion: true,
    })

    await page.goto('/settings/privacy')
    const location = page.getByRole('checkbox', {
      name: /Permitir usar mi ubicación/,
    })
    await location.uncheck()
    await expect(
      page.getByText(
        'La ubicación está desactivada. Puedes volver a activarla cuando quieras.',
      ),
    ).toBeVisible()

    await page.getByRole('radio', { name: /Público/ }).check()
    await expect(
      page.getByText('Listo. Tu privacidad quedó actualizada.'),
    ).toBeVisible()

    await page.reload()
    await expect(
      page.getByRole('checkbox', { name: /Permitir usar mi ubicación/ }),
    ).not.toBeChecked()
    await expect(page.getByRole('radio', { name: /Público/ })).toBeChecked()

    expect(
      await getUserSettings(userId, 'location_consent'),
    ).toMatchObject({ location_consent: false })
    expect(await getProfileVisibility(userId)).toBe('public')

    await page.goto('/tracks/record')
    await page.getByRole('button', { name: 'Empezar a grabar' }).click()
    await expect(
      page.getByText(
        'Has desactivado la ubicación en Ajustes › Privacidad. Actívala para grabar recorridos.',
      ),
    ).toBeVisible()
  } finally {
    if (userId) await deleteUser(userId)
  }
})

test('ajustes: almacenamiento usa fotos y descargas reales', async ({ page }) => {
  test.setTimeout(120_000)
  const email = `settings-storage-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await seedStorage(userId)
    await login(page, email)

    await page.goto('/settings/storage')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Almacenamiento' }),
    ).toBeVisible()
    await expect(page.getByText('3.0 MB de 500.0 MB')).toBeVisible()
    await expect(page.getByText('1.0 MB')).toBeVisible()
    await expect(page.getByText('2.0 MB')).toBeVisible()
    await expect(page.getByText('1 foto')).toBeVisible()
    await expect(page.getByText('1 zona descargada')).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'Gestionar fotos' }),
    ).toHaveAttribute('href', '/places')
    await expect(
      page.getByRole('link', { name: 'Gestionar descargas' }),
    ).toHaveAttribute('href', '/settings/offline')

    const progress = page.getByRole('progressbar', { name: 'Uso total' })
    await expect(progress).toHaveAttribute('aria-valuenow', '1')
  } finally {
    if (userId) await deleteUser(userId)
  }
})

test('pwa: el botón de instalar aparece y cambia al estado instalado', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const email = `settings-pwa-${Date.now()}@nortia.local`
  let userId: string | null = null

  try {
    userId = await createConfirmedUser(email, PASSWORD)
    await login(page, email)
    await page.goto('/settings/about')

    const card = page.getByTestId('install-card')
    await expect(card).toBeVisible()

    await page.evaluate(() => {
      const event = new Event('beforeinstallprompt', {
        cancelable: true,
      }) as Event & {
        prompt?: () => Promise<void>
        userChoice?: Promise<{ outcome: 'accepted'; platform: string }>
      }
      event.prompt = async () => {}
      event.userChoice = Promise.resolve({
        outcome: 'accepted',
        platform: 'web',
      })
      window.dispatchEvent(event)
    })

    await expect(card).toHaveAttribute('data-install-state', 'available')
    await page.getByRole('button', { name: 'Instalar Nortia' }).click()
    await expect(card).toHaveAttribute('data-install-state', 'installed')
    await expect(page.getByText('Nortia está instalada')).toBeVisible()
  } finally {
    if (userId) await deleteUser(userId)
  }
})
