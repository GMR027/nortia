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

export default defineConfig({
  envDir: '../../',
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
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
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        globIgnores: ['**/piper/**', '**/*.wasm', '**/sw.js'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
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
    include: ['@mintplex-labs/piper-tts-web', 'onnxruntime-web'],
  },
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    proxy: valhallaProxy,
  },
  preview: {
    host: true,
    port: 5173,
    proxy: valhallaProxy,
  },
})
