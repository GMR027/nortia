import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createErrorReporter,
  isIgnoredError,
  type ErrorReport,
} from './reporter'
import { sanitizeMessage, sanitizeText } from './sanitize'

function reporter(options: { enabled?: () => boolean } = {}) {
  const send = vi.fn(async (_report: ErrorReport) => undefined)
  return {
    send,
    ...createErrorReporter({
      app: 'web',
      version: '1.0.0',
      send,
      isEnabled: options.enabled,
      getScreen: () => '/places/5f0c2f3e-1a2b-4c3d-8e9f-001122334455',
    }),
  }
}

afterEach(() => vi.restoreAllMocks())

describe('informes de errores', () => {
  it('quita datos personales y ubicaciones', () => {
    const clean = sanitizeText(
      [
        'ana.perez+x@correo.com',
        'lat 24.142612, lng -110.312845',
        'https://nominatim.org/search?q=calle+5+de+mayo&lat=24.14',
        'Bearer abc.def.ghi',
        'eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl',
        '5f0c2f3e-1a2b-4c3d-8e9f-001122334455',
        'Unexpected token, "{"name":"Casa de mi abuela en el centro"}"',
      ].join('\n'),
    )
    for (const secret of [
      'ana', 'correo.com', '24.14', '110.3', 'mayo', 'abc.def', 'eyJ', '5f0c2f3e', 'abuela',
    ]) {
      expect(clean).not.toContain(secret)
    }
    expect(clean).toContain('https://nominatim.org/search')
  })

  it('conserva la línea y la columna de la traza', () => {
    expect(sanitizeText('at x (https://a.b/assets/index-Ab1.js:12:3456)')).toBe(
      'at x (https://a.b/assets/index-Ab1.js:12:3456)',
    )
    expect(sanitizeText('at x (http://a.b/src/App.tsx?t=17:12:34)')).toBe(
      'at x (http://a.b/src/App.tsx:12:34)',
    )
  })

  it('acorta el mensaje a su primera línea', () => {
    expect(sanitizeMessage('Falló\nsegunda línea')).toBe('Falló')
    expect(sanitizeMessage('x'.repeat(2_000))).toHaveLength(500)
  })

  it('ignora cortes de red y cancelaciones', () => {
    expect(isIgnoredError(new TypeError('Failed to fetch'))).toBe(true)
    expect(isIgnoredError(new DOMException('x', 'AbortError'))).toBe(true)
    expect(isIgnoredError('Script error.')).toBe(true)
    expect(isIgnoredError(new TypeError('a is undefined'))).toBe(false)
  })

  it('envía cada fallo una vez, con un máximo de cinco por sesión', () => {
    const { capture, send } = reporter()
    const error = new TypeError('a is undefined')
    capture(error)
    capture(error)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0]?.[0]).toMatchObject({
      app: 'web',
      message: 'TypeError: a is undefined',
      screen: '/places/[id]',
    })

    for (let index = 0; index < 10; index += 1) {
      capture(new Error(`fallo ${String.fromCharCode(97 + index)}`))
    }
    expect(send).toHaveBeenCalledTimes(5)
  })

  it('no envía nada si está desactivado ni rompe si el envío falla', () => {
    const off = reporter({ enabled: () => false })
    off.capture(new Error('x'))
    expect(off.send).not.toHaveBeenCalled()

    const { capture, send } = reporter()
    send.mockRejectedValueOnce(new Error('sin red'))
    expect(() => capture(new Error('y'))).not.toThrow()
    expect(() => capture({ secreto: 'z' })).not.toThrow()
    expect(send.mock.calls[1]?.[0].message).toBe('Error sin mensaje')
  })
})
