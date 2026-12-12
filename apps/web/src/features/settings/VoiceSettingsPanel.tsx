import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Check,
  Download,
  LoaderCircle,
  Play,
  Trash2,
  Volume2,
} from 'lucide-react'
import { FormAlert } from '../auth/FormAlert'
import { getTTSProvider } from '../voice/provider'
import { usePiperVoices } from '../voice/usePiperVoices'
import {
  DEFAULT_VOICE_SETTINGS,
  MAX_VOICE_RATE,
  MAX_VOICE_VOLUME,
  MIN_VOICE_RATE,
  MIN_VOICE_VOLUME,
  VOICE_OPTIONS,
  formatVoiceSize,
  parseVoiceSettings,
  voiceOption,
  type VoiceLocale,
  type VoiceSettings,
} from '../voice/voiceSettings'
import { useVoiceSettings } from '../voice/useVoiceSettings'

const primaryButtonClass =
  'min-h-12 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const secondaryButtonClass =
  'inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50'

function formatPercent(value: number): string {
  return `${Math.round(value * 100)} %`
}

export function VoiceSettingsPanel() {
  const { t } = useTranslation(['settings', 'auth'])
  const {
    settings: saved,
    ready,
    saving,
    updateSettings,
    error: settingsError,
  } = useVoiceSettings()
  const {
    providerKind,
    piperSupported,
    voices,
    loading: voicesLoading,
    error: voicesError,
    progress,
    downloadVoice,
    removeVoice,
  } = usePiperVoices()
  const [draft, setDraft] = useState<VoiceSettings>(saved)
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (ready && !busy) {
      setDraft(saved)
    }
  }, [busy, ready, saved])

  const provider = getTTSProvider()
  const providerSupported = provider.supported
  const selectedVoice = voices.find((voice) => voice.locale === draft.locale)
  const selectedReady =
    !piperSupported || Boolean(selectedVoice?.downloaded)
  const downloadBusy = Boolean(progress) || voicesLoading

  const update = <K extends keyof VoiceSettings>(
    key: K,
    value: VoiceSettings[K],
  ) => {
    setDraft((current) => ({ ...current, [key]: value }))
    setNotice(null)
    setError(null)
  }

  const handleDownload = async (locale: VoiceLocale) => {
    setError(null)
    setNotice(null)
    const result = await downloadVoice(locale)
    if (result === 'ok') {
      setNotice('settings:voiceDownloadedNotice')
    } else if (result === 'error') {
      setError('settings:voiceDownloadError')
    }
  }

  const handleRemove = async (locale: VoiceLocale) => {
    setError(null)
    setNotice(null)
    const ok = await removeVoice(locale)
    if (ok) {
      setNotice('settings:voiceRemoved')
    } else {
      setError('settings:voiceRemoveError')
    }
  }

  const handleTest = async () => {
    if (!providerSupported) {
      setError('settings:voiceTestError')
      return
    }

    if (!selectedReady) {
      setError('settings:voiceDownloadFirst')
      return
    }

    setError(null)
    setTesting(true)

    try {
      const option = voiceOption(draft.locale)
      await provider.speak(
        t(draft.locale === 'en_US' ? 'settings:voiceSampleEn' : 'settings:voiceSampleEs'),
        {
          voiceId: option.modelId,
          languageTag: option.languageTag,
          volume: draft.volume,
          rate: draft.rate,
        },
      )
    } catch {
      setError('settings:voiceTestError')
    } finally {
      setTesting(false)
    }
  }

  const handleSave = async () => {
    setBusy(true)
    setError(null)
    setNotice(null)

    try {
      const ok = await updateSettings(parseVoiceSettings(draft))
      if (ok) {
        setNotice('settings:voiceSaved')
      } else {
        setError('settings:voiceSaveError')
      }
    } finally {
      setBusy(false)
    }
  }

  const restoreDefaults = () => {
    setDraft({ ...DEFAULT_VOICE_SETTINGS })
    setError(null)
    setNotice(null)
  }

  return (
    <div className="grid gap-5">
      {!ready ? (
        <p
          role="status"
          className="rounded-xl border border-map-border bg-map-elevated px-4 py-3 text-base leading-snug text-map-muted"
        >
          {t('settings:voiceLoading')}
        </p>
      ) : null}
      {settingsError ? <FormAlert message={t('settings:voiceLoadError')} /> : null}
      {voicesError ? <FormAlert message={t(voicesError)} /> : null}
      {error ? <FormAlert message={t(`settings:${error}`)} /> : null}
      {notice ? (
        <p
          role="status"
          className="rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-base leading-snug text-success"
        >
          {t(notice)}
        </p>
      ) : null}

      {!piperSupported ? (
        <p className="rounded-xl border border-mercedes-accent/40 bg-mercedes-accent/10 px-4 py-3 text-base leading-snug text-mercedes-accent">
          {t('settings:voiceBrowserEngine')}
        </p>
      ) : null}

      <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
        <h2 className="text-title font-semibold leading-tight">
          {t('settings:voiceVoiceTitle')}
        </h2>
        <p className="mt-2 text-body leading-relaxed text-map-muted">
          {t('settings:voiceVoiceBody')}
        </p>

        <div
          role="radiogroup"
          aria-label={t('settings:voiceVoiceTitle')}
          className="mt-5 grid gap-3 lg:grid-cols-3"
        >
          {VOICE_OPTIONS.map((option) => {
            const voice = voices.find((item) => item.locale === option.locale)
            const downloaded = Boolean(voice?.downloaded)
            const selected = draft.locale === option.locale
            const voiceProgress =
              progress?.locale === option.locale ? progress : null
            const isDownloading = Boolean(voiceProgress)

            return (
              <div
                key={option.locale}
                className={`flex flex-col rounded-xl border p-4 transition-colors ${
                  selected
                    ? 'border-mercedes-accent bg-map-primary-strong'
                    : 'border-map-border bg-map-primary'
                }`}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={!ready}
                  onClick={() => update('locale', option.locale)}
                  className="flex flex-1 items-start gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-full border ${
                      selected
                        ? 'border-mercedes-accent bg-mercedes-accent text-accent-contrast'
                        : 'border-map-border text-map-muted'
                    }`}
                  >
                    {selected ? <Check size={18} /> : <Volume2 size={17} />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-base font-semibold text-map-text">
                      {t(`settings:${option.labelKey}`)}
                    </span>
                    <span className="mt-1 block text-sm leading-snug text-map-muted">
                      {t(`settings:${option.nameKey}`)}
                    </span>
                    <span className="mt-1 block text-xs text-map-muted">
                      {formatVoiceSize(option.sizeBytes)}
                    </span>
                  </span>
                </button>

                <div className="mt-3 border-t border-map-border/70 pt-3">
                  {piperSupported ? (
                    downloaded ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-sm text-success">
                          <Check aria-hidden="true" size={15} />
                          {t('settings:voiceDownloaded')}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleRemove(option.locale)}
                          disabled={downloadBusy || !ready || voicesLoading}
                          aria-label={t('settings:voiceRemoveDownload')}
                          title={t('settings:voiceRemoveDownload')}
                          className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-danger transition-colors hover:bg-danger/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Trash2 aria-hidden="true" size={16} />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleDownload(option.locale)}
                          disabled={downloadBusy || !ready || voicesLoading}
                          className={secondaryButtonClass}
                        >
                          {isDownloading ? (
                            <LoaderCircle
                              aria-hidden="true"
                              size={16}
                              className="animate-spin"
                            />
                          ) : (
                            <Download aria-hidden="true" size={16} />
                          )}
                          {isDownloading
                            ? t('settings:voiceDownloading')
                            : t('settings:voiceDownload')}
                        </button>
                        {isDownloading ? (
                          <div className="mt-2 text-sm text-map-muted">
                            {voiceProgress?.percent !== null &&
                            voiceProgress?.percent !== undefined ? (
                              <span>
                                {t('settings:voiceDownloadingPercent', {
                                  percent: voiceProgress.percent,
                                })}
                              </span>
                            ) : null}
                            <span className="mt-2 block h-2 overflow-hidden rounded-full bg-map-border">
                              <span
                                className="block h-full rounded-full bg-mercedes-accent transition-[width] duration-300"
                                style={{
                                  width: `${voiceProgress?.percent ?? 6}%`,
                                }}
                              />
                            </span>
                          </div>
                        ) : null}
                      </>
                    )
                  ) : (
                    <span className="text-sm text-map-muted">
                      {t('settings:voiceBrowserAvailable')}
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {voicesLoading ? (
          <p className="mt-3 text-sm text-map-muted">
            {t('settings:voiceCheckingDownloads')}
          </p>
        ) : null}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-title font-semibold leading-tight">
              {t('settings:voiceVolumeTitle')}
            </h2>
            <span className="text-2xl font-semibold text-mercedes-accent">
              {formatPercent(draft.volume)}
            </span>
          </div>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('settings:voiceVolumeBody')}
          </p>
          <label className="mt-5 block">
            <span className="sr-only">{t('settings:voiceVolumeTitle')}</span>
            <input
              type="range"
              min={MIN_VOICE_VOLUME}
              max={MAX_VOICE_VOLUME}
              step={0.05}
              value={draft.volume}
              disabled={!ready}
              onChange={(event) =>
                update('volume', Number(event.target.value))
              }
              aria-valuetext={formatPercent(draft.volume)}
              className="h-3 w-full cursor-pointer accent-mercedes-accent disabled:cursor-not-allowed disabled:opacity-50"
            />
          </label>
        </section>

        <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-title font-semibold leading-tight">
              {t('settings:voiceRateTitle')}
            </h2>
            <span className="text-2xl font-semibold text-mercedes-accent">
              {draft.rate.toFixed(2)}×
            </span>
          </div>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('settings:voiceRateBody')}
          </p>
          <label className="mt-5 block">
            <span className="sr-only">{t('settings:voiceRateTitle')}</span>
            <input
              type="range"
              min={MIN_VOICE_RATE}
              max={MAX_VOICE_RATE}
              step={0.05}
              value={draft.rate}
              disabled={!ready}
              onChange={(event) => update('rate', Number(event.target.value))}
              aria-valuetext={`${draft.rate.toFixed(2)}x`}
              className="h-3 w-full cursor-pointer accent-mercedes-accent disabled:cursor-not-allowed disabled:opacity-50"
            />
          </label>
        </section>
      </div>

      <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleTest()}
            disabled={
              !providerSupported || !ready || !selectedReady || testing || saving
            }
            className={secondaryButtonClass}
          >
            {testing ? (
              <LoaderCircle aria-hidden="true" size={18} className="animate-spin" />
            ) : (
              <Play aria-hidden="true" size={18} />
            )}
            {testing ? t('settings:voiceTesting') : t('settings:voiceTest')}
          </button>
          {!selectedReady && piperSupported ? (
            <span className="text-sm leading-snug text-mercedes-accent">
              {t('settings:voiceDownloadFirst')}
            </span>
          ) : null}
        </div>
        <p className="mt-3 text-sm leading-snug text-map-muted">
          {t('settings:voiceTestHint')}
        </p>
      </section>

      <section className="rounded-2xl border border-map-border bg-map-elevated p-5 text-sm leading-snug text-map-muted shadow-panel sm:p-6">
        <p>{t('settings:voiceOfflineNote')}</p>
        <p className="mt-2">{t('settings:voiceFallbackNote')}</p>
        {providerKind === 'browser' ? (
          <p className="mt-2">{t('settings:voiceBrowserNote')}</p>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={primaryButtonClass}
          onClick={() => void handleSave()}
          disabled={busy || saving || !ready}
        >
          {busy || saving
            ? t('settings:voiceSaving')
            : t('settings:voiceSave')}
        </button>
        <button
          type="button"
          onClick={restoreDefaults}
          disabled={!ready || busy || saving}
          className="min-h-12 rounded-lg border border-map-border px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t('settings:voiceRestore')}
        </button>
      </div>
    </div>
  )
}
