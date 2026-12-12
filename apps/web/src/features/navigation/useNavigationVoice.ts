import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import {
  shouldAnnounceStage,
  voicePrefix,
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
  maneuverId: string | null | undefined
  routeKey: string
  enabled: boolean
}

const STAGES: VoiceStage[] = ['far', 'approach', 'now']

/**
 * Compone las frases de navegación y las envía al proveedor de voz.
 * Anuncia 1 km, 300 m y “ahora”, una vez por maniobra.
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
  const { i18n } = useTranslation('navigation')
  const t = useMemo(
    () => i18n.getFixedT(language, 'navigation'),
    [i18n, language],
  )
  const { settings } = useVoiceSettings()
  const provider = getTTSProvider()
  const supported = provider.supported
  const announcedRef = useRef<Map<string, Set<VoiceStage>>>(new Map())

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

    const announced =
      announcedRef.current.get(maneuverId) ?? new Set<VoiceStage>()
    announcedRef.current.set(maneuverId, announced)

    for (const stage of STAGES) {
      if (!shouldAnnounceStage(distance, stage)) continue
      if (announced.has(stage)) continue

      announced.add(stage)
      const prefix = voicePrefix(distance)
      const prefixText = prefix.options
        ? t(prefix.key, prefix.options)
        : t(prefix.key)
      void speak(`${prefixText}, ${instruction}`)
    }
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
