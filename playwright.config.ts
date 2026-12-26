import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  globalSetup: process.env.CI ? './e2e/warmup.ts' : undefined,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  // Cada navegador dibuja WebGL con la CPU: más de tres a la vez saturan el equipo.
  workers: process.env.CI ? undefined : 3,
  // En GitHub, además, marca cada fallo en la página de la ejecución.
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  // Las máquinas de GitHub dibujan el mapa bastante más despacio.
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: /admin-content\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
        },
      },
    },
    {
      // Este archivo publica documentos legales y versiones globales. Lo
      // ejecutamos después del resto para no interferir con otras pruebas.
      name: 'admin-content',
      testMatch: /admin-content\.spec\.ts/,
      dependencies: ['chromium'],
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
        },
      },
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter @nortia/web dev',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: 'pnpm --filter @nortia/admin dev',
      url: 'http://localhost:5174',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
})
