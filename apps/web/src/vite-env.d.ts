/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string
  readonly VITE_API_URL?: string
  readonly VITE_OVERPASS_URL?: string
  /** Opcional. En desarrollo la app usa /valhalla (proxy de Vite). */
  readonly VITE_VALHALLA_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
