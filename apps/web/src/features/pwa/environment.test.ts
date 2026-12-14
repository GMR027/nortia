import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  detectEnvironment,
  sameEnvironment,
} from '../../lib/environment'

function media(matches: boolean) {
  return {
    matches,
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as MediaQueryList
}

function stubEnvironment({
  standalone,
  coarse,
  userAgent,
  touchPoints = 0,
}: {
  standalone: boolean
  coarse: boolean
  userAgent: string
  touchPoints?: number
}) {
  vi.stubGlobal('window', {
    matchMedia: (query: string) => {
      if (query.includes('display-mode')) return media(standalone)
      if (query.includes('pointer')) return media(coarse)
      return media(false)
    },
  })
  vi.stubGlobal('navigator', {
    userAgent,
    maxTouchPoints: touchPoints,
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('entorno de la PWA', () => {
  it('detecta una PWA móvil en modo standalone', () => {
    stubEnvironment({
      standalone: true,
      coarse: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 14) Mobile',
    })

    const environment = detectEnvironment()
    expect(environment.isPWA).toBe(true)
    expect(environment.isMobile).toBe(true)
    expect(environment.isDesktop).toBe(false)
    expect(environment.isIOS).toBe(false)
  })

  it('detecta escritorio y iPhone/iPad', () => {
    stubEnvironment({
      standalone: false,
      coarse: false,
      userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/131',
    })
    const desktop = detectEnvironment()
    expect(desktop.isPWA).toBe(false)
    expect(desktop.isMobile).toBe(false)
    expect(desktop.isDesktop).toBe(true)

    stubEnvironment({
      standalone: false,
      coarse: true,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    })
    const iphone = detectEnvironment()
    expect(iphone.isIOS).toBe(true)
    expect(sameEnvironment(desktop, iphone)).toBe(false)
  })
})
