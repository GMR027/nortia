import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  // Solo en desarrollo: la app debe mostrar mensajes amables, nunca claves ni errores técnicos.
  console.warn('Nortia necesita VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env.')
}

export const supabase = createClient(url ?? 'http://localhost:8010', anonKey ?? '', {
  auth: {
    flowType: 'implicit',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    experimental: {
      recoveryCodes: true,
    },
  },
})
