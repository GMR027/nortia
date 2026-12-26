/// <reference types="vite/client" />

declare const __APP_VERSION__: string
declare const __APP_BUILD__: string

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string
  readonly VITE_API_URL?: string
  readonly VITE_WEB_URL?: string
  readonly VITE_OVERPASS_URL?: string
  /** Opcional. En desarrollo la app usa /valhalla (proxy de Vite). */
  readonly VITE_VALHALLA_URL?: string
  /** Opcional. Si se deja vacío, se usa la instancia pública de Nominatim. */
  readonly VITE_NOMINATIM_URL?: string
  /** Clave pública VAPID para las notificaciones push. */
  readonly VITE_VAPID_PUBLIC_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
