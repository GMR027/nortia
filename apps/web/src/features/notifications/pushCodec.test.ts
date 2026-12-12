import { describe, expect, it } from 'vitest'
import { base64UrlToUint8Array } from './pushCodec'

describe('VAPID base64url', () => {
  it('convierte una clave sin padding en bytes', () => {
    expect(Array.from(base64UrlToUint8Array('AQID'))).toEqual([1, 2, 3])
    expect(base64UrlToUint8Array('AQID')).toBeInstanceOf(Uint8Array)
  })

  it('acepta los caracteres - y _ de base64url', () => {
    expect(Array.from(base64UrlToUint8Array('-_8'))).toEqual([0xfb, 0xff])
  })
})
