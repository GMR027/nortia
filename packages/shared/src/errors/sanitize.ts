const MAX_MESSAGE = 500
const MAX_STACK = 6_000

/**
 * Quita de un texto técnico lo que podría identificar a alguien o decir dónde
 * está: correos, sesiones, identificadores, coordenadas y búsquedas.
 */
export function sanitizeText(text: string): string {
  return (
    text
      // Parámetros de una URL; conserva la línea y columna de una traza.
      .replace(
        /[?#][^\s"'`)]*?(?=(?::\d+){1,2}(?:[\s"'`)]|$)|[\s"'`)]|$)/g,
        '',
      )
      .replace(/\beyJ[\w-]+(?:\.[\w-]+){1,2}/g, '[token]')
      .replace(/\bBearer\s+\S+/gi, 'Bearer [token]')
      .replace(/[\w.+-]+(?:@|%40)[\w-]+(?:\.[\w-]+)+/gi, '[correo]')
      .replace(
        /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
        '[id]',
      )
      .replace(/\b[0-9a-f]{32,}\b/gi, '[id]')
      .replace(/-?\b\d{1,3}\.\d{3,}\b/g, '[n]')
      // Un texto largo entre comillas suele ser contenido, no código.
      .replace(/"[^"\n]{25,}"/g, '"[texto]"')
      .replace(/'[^'\n]{25,}'/g, "'[texto]'")
  )
}

export function sanitizeMessage(message: string): string {
  // Una traza empieza repitiendo el mensaje: aquí solo interesa la primera línea.
  return sanitizeText(message.split('\n')[0] ?? '').slice(0, MAX_MESSAGE)
}

export function sanitizeStack(stack: string): string {
  return sanitizeText(stack).slice(0, MAX_STACK)
}
