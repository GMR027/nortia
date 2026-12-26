import { createErrorReporter, sendErrorReport } from '@nortia/shared/errors'

export const errorReporter = createErrorReporter({
  app: 'admin',
  version: [__APP_VERSION__, __APP_BUILD__].filter(Boolean).join('+'),
  send: (report) =>
    sendErrorReport(
      import.meta.env.VITE_SUPABASE_URL ?? 'http://localhost:8010',
      import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
      report,
    ),
})
