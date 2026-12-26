import { sanitizeMessage, sanitizeStack, sanitizeText } from './sanitize'

export type ErrorReport = {
  app: 'web' | 'admin'
  version: string
  message: string
  stack: string
  screen: string
}

export type ErrorReporterOptions = {
  app: ErrorReport['app']
  version: string
  send: (report: ErrorReport) => Promise<unknown>
  isEnabled?: () => boolean
  getScreen?: () => string
}

export type ErrorReporter = {
  capture: (error: unknown, componentStack?: string | null) => void
  /** Escucha los errores que nadie atrapó. Devuelve cómo dejar de hacerlo. */
  install: (target?: Window) => () => void
}

const MAX_PER_SESSION = 5

// Cortes de red, cancelaciones y avisos del navegador: no son fallos nuestros.
const IGNORED_NAMES = new Set([
  'AbortError',
  'TimeoutError',
  'AuthRetryableFetchError',
])
const IGNORED_MESSAGES =
  /failed to fetch|load failed|networkerror|network request failed|^script error\.?$|resizeobserver loop|the operation was aborted|cancell?ed/i

function describe(error: unknown): { name: string; message: string; stack: string } {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message || error.name,
      stack: error.stack ?? '',
    }
  }
  if (typeof error === 'string') return { name: '', message: error, stack: '' }
  if (error && typeof error === 'object') {
    const { name, message } = error as { name?: unknown; message?: unknown }
    return {
      name: typeof name === 'string' ? name : '',
      // Un objeto suelto puede traer datos: solo se usa su mensaje.
      message: typeof message === 'string' ? message : 'Error sin mensaje',
      stack: '',
    }
  }
  return { name: '', message: 'Error sin mensaje', stack: '' }
}

export function isIgnoredError(error: unknown): boolean {
  const { name, message } = describe(error)
  return IGNORED_NAMES.has(name) || IGNORED_MESSAGES.test(message)
}

export function createErrorReporter({
  app,
  version,
  send,
  isEnabled = () => true,
  getScreen = () => window.location.pathname,
}: ErrorReporterOptions): ErrorReporter {
  const seen = new Set<string>()

  const capture: ErrorReporter['capture'] = (error, componentStack) => {
    // Informar de un fallo nunca debe provocar otro.
    try {
      if (!isEnabled() || seen.size >= MAX_PER_SESSION) return
      if (isIgnoredError(error)) return

      const { name, message, stack } = describe(error)
      const title =
        name && name !== 'Error' && !message.startsWith(name)
          ? `${name}: ${message}`
          : message
      const report: ErrorReport = {
        app,
        version,
        message: sanitizeMessage(title),
        stack: sanitizeStack(
          [stack, componentStack?.trim()].filter(Boolean).join('\n--\n'),
        ),
        screen: sanitizeText(getScreen()).slice(0, 120),
      }

      const key = `${report.message}\n${report.stack.slice(0, 300)}`
      if (seen.has(key)) return
      seen.add(key)

      void send(report).catch(() => undefined)
    } catch {
      // Sin informe, pero la app sigue.
    }
  }

  return {
    capture,
    install(target = window) {
      const onError = (event: ErrorEvent) => {
        // Un recurso que no carga (una imagen) no trae error.
        if (event.error || event.message) capture(event.error ?? event.message)
      }
      const onRejection = (event: PromiseRejectionEvent) => capture(event.reason)

      target.addEventListener('error', onError)
      target.addEventListener('unhandledrejection', onRejection)
      return () => {
        target.removeEventListener('error', onError)
        target.removeEventListener('unhandledrejection', onRejection)
      }
    },
  }
}

/**
 * Envía el informe a la base de Nortia. Usa la llave pública y no la sesión:
 * el informe no queda asociado a ninguna cuenta.
 */
export function sendErrorReport(
  supabaseUrl: string,
  anonKey: string,
  report: ErrorReport,
): Promise<Response> {
  return fetch(
    `${supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/report_client_error`,
    {
      method: 'POST',
      keepalive: true,
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_app: report.app,
        p_version: report.version,
        p_message: report.message,
        p_stack: report.stack,
        p_screen: report.screen,
      }),
    },
  )
}
