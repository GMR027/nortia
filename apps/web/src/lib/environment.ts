export type Environment = {
  isPWA: boolean
  isMobile: boolean
  isDesktop: boolean
  isIOS: boolean
}

/** La app Android empaqueta la web y se identifica con este sufijo. */
export function isNativeAndroidShell(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    /NortiaAndroid\//.test(navigator.userAgent)
  )
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  )
}

function isMobileDevice(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  )
}

export function detectEnvironment(): Environment {
  const isPWA = isStandalone()
  const isMobile = isMobileDevice()
  return {
    isPWA,
    isMobile,
    isDesktop: !isMobile,
    isIOS: isIosDevice(),
  }
}

export function sameEnvironment(
  left: Environment,
  right: Environment,
): boolean {
  return (
    left.isPWA === right.isPWA &&
    left.isMobile === right.isMobile &&
    left.isDesktop === right.isDesktop &&
    left.isIOS === right.isIOS
  )
}
