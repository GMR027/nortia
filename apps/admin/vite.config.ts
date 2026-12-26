import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import packageJson from './package.json'

export default defineConfig({
  envDir: '../../',
  build: {
    // Con número de despliegue se generan mapas para leer las trazas. El
    // Dockerfile los separa: nunca se publican.
    sourcemap: process.env.NORTIA_BUILD ? 'hidden' : false,
  },
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
    __APP_BUILD__: JSON.stringify(process.env.NORTIA_BUILD ?? ''),
  },
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5174,
    strictPort: true,
  },
  preview: {
    host: true,
    port: 5174,
  },
})
