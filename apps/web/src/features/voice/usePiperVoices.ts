import { useCallback, useEffect, useRef, useState } from 'react'
import { getTTSProvider } from './provider'
import type { TTSProgress, TTSVoice } from './TTSProvider'
import { VOICE_OPTIONS, type VoiceLocale } from './voiceSettings'

export type VoiceDownloadProgress = TTSProgress & {
  locale: VoiceLocale
  percent: number | null
}

const INITIAL_VOICES: TTSVoice[] = VOICE_OPTIONS.map((option) => ({
  ...option,
  downloaded: false,
}))

export type VoiceDownloadResult = 'ok' | 'busy' | 'error'

export function usePiperVoices() {
  const provider = getTTSProvider()
  const [voices, setVoices] = useState<TTSVoice[]>(INITIAL_VOICES)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<VoiceDownloadProgress | null>(null)
  const downloadingRef = useRef(false)
  const downloadedRef = useRef<Set<VoiceLocale>>(new Set())

  const refresh = useCallback(
    async (reportError = true) => {
      try {
        const list = await provider.listVoices()
        setVoices(list)
        setError(null)
        return true
      } catch {
        if (reportError) setError('voiceListError')
        return false
      } finally {
        setLoading(false)
      }
    },
    [provider],
  )

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    downloadedRef.current = new Set(
      voices.filter((voice) => voice.downloaded).map((voice) => voice.locale),
    )
  }, [voices])

  const downloadVoice = useCallback(
    async (locale: VoiceLocale): Promise<VoiceDownloadResult> => {
      if (downloadingRef.current) return 'busy'

      const option = VOICE_OPTIONS.find((item) => item.locale === locale)
      if (!option || !provider.prepareVoice) {
        setError('voiceDownloadsUnsupported')
        return 'error'
      }

      if (downloadedRef.current.has(locale)) {
        return 'ok'
      }

      downloadingRef.current = true
      setError(null)
      setProgress({ locale, loaded: 0, total: option.sizeBytes, percent: 0 })

      try {
        await provider.prepareVoice(option.modelId, (next) => {
          setProgress({
            locale,
            loaded: next.loaded,
            total: next.total || option.sizeBytes,
            percent:
              next.total > 0
                ? Math.min(100, Math.round((next.loaded / next.total) * 100))
                : null,
          })
        })

        // El modelo ya está en OPFS. Lo marcamos antes de releer para que
        // un doble toque no vuelva a descargar la misma voz.
        downloadedRef.current.add(locale)
        setVoices((current) =>
          current.map((voice) =>
            voice.locale === locale
              ? { ...voice, downloaded: true }
              : voice,
          ),
        )
        await refresh(false)
        return 'ok'
      } catch {
        setError('voiceDownloadError')
        return 'error'
      } finally {
        downloadingRef.current = false
        setProgress(null)
      }
    },
    [provider, refresh, voices],
  )

  const removeVoice = useCallback(
    async (locale: VoiceLocale) => {
      const option = VOICE_OPTIONS.find((item) => item.locale === locale)
      if (!option || !provider.removeVoice) {
        setError('voiceDownloadsUnsupported')
        return false
      }

      setError(null)
      try {
        await provider.removeVoice(option.modelId)
        downloadedRef.current.delete(locale)
        await refresh()
        return true
      } catch {
        setError('voiceRemoveError')
        return false
      }
    },
    [provider, refresh],
  )

  return {
    providerKind: provider.kind,
    piperSupported: provider.kind === 'piper',
    voices,
    loading,
    error,
    progress,
    downloadVoice,
    removeVoice,
    refresh,
  }
}
