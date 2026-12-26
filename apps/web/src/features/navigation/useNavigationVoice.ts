import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import {
  isLaterStage,
  smoothSpeed,
  voicePrefix,
  voiceStageFor,
  type VoiceStage,
} from '../voice/announcement'
import { getTTSProvider } from '../voice/provider'
import { useVoiceSettings } from '../voice/useVoiceSettings'
import { voiceForSession } from '../voice/voiceSettings'

type UseNavigationVoiceOptions = {
  language: 'es' | 'en'
  muted: boolean
  instruction: string | null | undefined
  distance: number | null
  /** Velocidad del GPS en m/s, si la da. */
  speed: number | null
  maneuverId: string | null | undefined
  routeKey: string
  enabled: boolean
}

/**
 * Compone las frases de navegación y las envía al proveedor de voz.
 * Avisa hasta tres veces por maniobra, con una antelación que depende de la
 * velocidad: a pie basta con unos metros, en carretera hace falta más de 1 km.
 */
export function useNavigationVoice({
  language,
  muted,
  instruction,
  distance,
  speed,
  maneuverId,
  routeKey,
  enabled,
}: UseNavigationVoiceOptions) {
  const { i18n } = useTranslation('navigation')
  const t = useMemo(
    () => i18n.getFixedT(language, 'navigation'),
    [i18n, language],
  )
  const { settings } = useVoiceSettings()
  const provider = getTTSProvider()
  const supported = provider.supported
  const announcedRef = useRef<Map<string, VoiceStage>>(new Map())
  const speedRef = useRef<number | null>(null)

  const speak = useCallback(
    (text: string) => {
      if (!supported || muted || !text.trim()) return Promise.resolve()

      const voice = voiceForSession(settings, language)
      return provider
        .speak(text, {
          voiceId: voice.modelId,
          languageTag: voice.languageTag,
          volume: settings.volume,
          rate: settings.rate,
        })
        .catch(() => undefined)
    },
    [language, muted, provider, settings, supported],
  )

  useEffect(() => {
    announcedRef.current.clear()
    provider.stop()
  }, [provider, routeKey])

  // Va antes que el aviso para que use la velocidad de esta misma lectura.
  useEffect(() => {
    speedRef.current = smoothSpeed(speedRef.current, speed)
  }, [distance, speed])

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

    const stage = voiceStageFor(distance, speedRef.current)
    if (!stage) return
    if (!isLaterStage(stage, announcedRef.current.get(maneuverId))) return

    announcedRef.current.set(maneuverId, stage)
    const prefix = voicePrefix(distance, stage)
    const prefixText = prefix.options
      ? t(prefix.key, prefix.options)
      : t(prefix.key)
    void speak(`${prefixText}, ${instruction}`)
  }, [
    distance,
    enabled,
    instruction,
    maneuverId,
    muted,
    speak,
    supported,
    t,
  ])

  useEffect(() => {
    if (muted || !enabled) provider.stop()
  }, [enabled, muted, provider])

  useEffect(
    () => () => {
      provider.stop()
    },
    [provider],
  )

  const stop = useCallback(() => {
    provider.stop()
  }, [provider])

  const speakArrival = useCallback(
    () => speak(t('arrivedVoice')),
    [speak, t],
  )

  return { supported, speak, speakArrival, stop }
}
