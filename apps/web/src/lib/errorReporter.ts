import { createErrorReporter, sendErrorReport } from '@nortia/shared/errors'

const STORAGE_KEY = 'nortia.errorReports'

/** Preferencia de este dispositivo. Activada mientras no se diga lo contrario. */
export function errorReportsEnabled(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== '0'
  } catch {
    return true
  }
}

export function setErrorReportsEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0')
  } catch {
    // Sin almacenamiento no se puede recordar la elección.
  }
}

export const errorReporter = createErrorReporter({
  app: 'web',
  version: [__APP_VERSION__, __APP_BUILD__].filter(Boolean).join('+'),
  isEnabled: errorReportsEnabled,
  send: (report) =>
    sendErrorReport(
      import.meta.env.VITE_SUPABASE_URL ?? 'http://localhost:8010',
      import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
      report,
    ),
})
