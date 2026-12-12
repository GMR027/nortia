import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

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
  plugins: [react(), tailwindcss()],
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
