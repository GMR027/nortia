import { useEffect, useRef } from 'react'
import { shouldAnnounce } from './navigation'

type UseNavigationVoiceOptions = {
  language: 'es' | 'en'
  muted: boolean
  instruction: string | null | undefined
  distance: number | null
  maneuverId: string | null | undefined
  routeKey: string
  enabled: boolean
}

/**
 * Anuncia cada maniobra una sola vez al entrar en los últimos 400 m.
 * Usa la voz del navegador; no envía audio a ningún servidor.
 */
export function useNavigationVoice({
  language,
  muted,
  instruction,
  distance,
  maneuverId,
  routeKey,
  enabled,
}: UseNavigationVoiceOptions) {
  const supported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    'SpeechSynthesisUtterance' in window
  const announcedRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    announcedRef.current.clear()
  }, [routeKey])

  useEffect(() => {
    if (
      !supported ||
      muted ||
      !enabled ||
      !instruction ||
      !maneuverId ||
      distance === null
    ) {
      return
    }

    if (announcedRef.current.has(maneuverId)) return
    if (!shouldAnnounce(distance, false)) return

    announcedRef.current.add(maneuverId)

    const utterance = new SpeechSynthesisUtterance(instruction)
    utterance.lang = language === 'es' ? 'es-MX' : 'en-US'
    utterance.rate = 1

    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
  }, [
    distance,
    enabled,
    instruction,
    language,
    maneuverId,
    muted,
    supported,
  ])

  useEffect(() => {
    if (muted && supported) {
      window.speechSynthesis.cancel()
    }
  }, [muted, supported])

  useEffect(
    () => () => {
      if (supported) window.speechSynthesis.cancel()
    },
    [supported],
  )

  return { supported }
}
