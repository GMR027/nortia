import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import packageJson from './package.json'

// Valhalla no manda CORS. La app lo llama por /valhalla y Vite hace de puente.
const valhallaProxy = {
  '/valhalla': {
    target: 'http://localhost:8002',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/valhalla/, ''),
  },
}

// En desarrollo/pruebas locales los catálogos y paquetes vienen del clúster.
const routePacksProxy = {
  '/route-packs': {
    target: 'https://nortia.iguzman.com.mx',
    changeOrigin: true,
  },
}

// Supabase viaja por el mismo origen HTTPS en pruebas con celular para evitar
// contenido mixto y CORS. `/sb/auth/v1/...` se reenvía a Kong sin el prefijo.
const supabaseProxy = {
  '/sb': {
    target: 'http://localhost:8010',
    changeOrigin: true,
    ws: true,
    rewrite: (path: string) => path.replace(/^\/sb/, ''),
  },
}

const certsDir = resolve(
  fileURLToPath(new URL('.', import.meta.url)),
  '../../infra/certs',
)
const mobileHttps =
  process.env.NORTIA_HTTPS === '1' && existsSync(resolve(certsDir, 'mobile.crt'))
    ? {
        key: readFileSync(resolve(certsDir, 'mobile.key')),
        cert: readFileSync(resolve(certsDir, 'mobile.crt')),
      }
    : undefined

const serverPort = Number(process.env.NORTIA_PORT ?? 5173)

export default defineConfig({
  envDir: '../../',
  build: {
    // Con número de despliegue se generan mapas para leer las trazas. El
    // Dockerfile los separa: nunca se publican.
    sourcemap: process.env.NORTIA_BUILD ? 'hidden' : false,
  },
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
    // Número de despliegue: distingue entregas con la misma versión.
    __APP_BUILD__: JSON.stringify(process.env.NORTIA_BUILD ?? ''),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      manifest: {
        id: '/',
        name: 'Nortia · Mapas y navegación',
        short_name: 'Nortia',
        description:
          'Mapas y navegación simples, con datos libres de OpenStreetMap.',
        lang: 'es',
        start_url: '/map',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#0b1a2b',
        theme_color: '#0b1a2b',
        categories: ['navigation', 'travel', 'maps'],
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icons/icon-1024.png',
            sizes: '1024x1024',
            type: 'image/png',
          },
        ],
        shortcuts: [
          {
            name: 'Mapa',
            short_name: 'Mapa',
            url: '/map',
            description: 'Abrir el mapa de Nortia',
          },
          {
            name: 'Soporte',
            short_name: 'Soporte',
            url: '/support',
            description: 'Crear o revisar un ticket de soporte',
          },
        ],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,wasm}'],
        globIgnores: ['**/piper/**', '**/sw.js', '**/ort*.wasm'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
      devOptions: {
        enabled: true,
        type: 'module',
      },
    }),
  ],
  worker: {
    format: 'es',
  },
  optimizeDeps: {
    // Se importan dentro del worker de voz; preoptimizarlos evita que Vite
    // recargue la app entera la primera vez que se habla.
    include: [
      '@mintplex-labs/piper-tts-web',
      'onnxruntime-web',
      '@adret-maps/valhalla-wasm',
    ],
  },
  server: {
    host: true,
    port: serverPort,
    strictPort: true,
    https: mobileHttps,
    proxy: { ...valhallaProxy, ...supabaseProxy, ...routePacksProxy },
  },
  preview: {
    host: true,
    port: serverPort,
    strictPort: true,
    https: mobileHttps,
    proxy: { ...valhallaProxy, ...supabaseProxy, ...routePacksProxy },
  },
})
