import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ImagePlus, RotateCw, Upload } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { FormAlert } from '../auth/FormAlert'
import { MarkerVisual } from '../marker/MarkerVisual'
import { MARKER_PRESET_DEFINITIONS } from '../marker/presets'
import {
  DEFAULT_MARKER_SETTINGS,
  MARKER_MAX_BYTES,
  MARKER_MIN_SCALE,
  MARKER_MAX_SCALE,
  markerIsImageAllowed,
  type MarkerAnchor,
  type MarkerPreset,
  type MarkerSettings,
} from '../marker/types'
import {
  MarkerImageError,
  removeMarkerImage,
  uploadMarkerImage,
  useMarkerSettings,
  useUpdateMarkerSettings,
} from '../marker/useMarkerSettings'
import { useMapPreferences } from '../map/MapPreferencesContext'
import { SettingsNav } from './SettingsNav'

const primaryButtonClass =
  'min-h-12 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const ANCHOR_OPTIONS: Array<{ value: MarkerAnchor; key: string }> = [
  { value: 'center', key: 'markerAnchorCenter' },
  { value: 'top', key: 'markerAnchorTop' },
  { value: 'bottom', key: 'markerAnchorBottom' },
]

function fileExtension(file: File): string {
  if (file.type === 'image/webp') return 'webp'
  if (file.type === 'image/png') return 'png'
  return 'imagen'
}

function errorKey(error: unknown): string {
  if (error instanceof MarkerImageError) {
    if (error.code === 'markerType') return 'markerType'
    if (error.code === 'markerTooLarge') return 'markerTooLarge'
    return 'markerUploadError'
  }

  return 'markerSaveError'
}

export function MarkerSettingsPage() {
  const { t } = useTranslation(['settings', 'auth'])
  const { user } = useAuth()
  const saved = useMarkerSettings()
  const updateSettings = useUpdateMarkerSettings()
  const { mapStyle } = useMapPreferences()
  const [draft, setDraft] = useState<MarkerSettings>(saved.settings)
  const [customFile, setCustomFile] = useState<File | null>(null)
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null)
  const [previewNight, setPreviewNight] = useState(mapStyle === 'dark')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const ready = !saved.loading

  useEffect(() => {
    if (!saved.loading && !customFile) {
      setDraft(saved.settings)
    }
  }, [customFile, saved.loading, saved.settings])

  useEffect(() => {
    if (!customFile) {
      setLocalPreviewUrl(null)
      return
    }

    const url = URL.createObjectURL(customFile)
    setLocalPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [customFile])

  const previewImage = localPreviewUrl ?? saved.imageUrl
  const previewSettings = draft
  const hasCustomImage = Boolean(
    localPreviewUrl || saved.settings.customPath,
  )

  const update = <K extends keyof MarkerSettings>(
    key: K,
    value: MarkerSettings[K],
  ) => {
    setDraft((current) => ({ ...current, [key]: value }))
    setNotice(null)
    setError(null)
  }

  const selectPreset = (preset: MarkerPreset) => {
    if (preset === 'custom_png') {
      if (hasCustomImage) {
        update('preset', preset)
      } else {
        fileInputRef.current?.click()
      }
      return
    }

    setCustomFile(null)
    update('preset', preset)
  }

  const handleFile = (file: File | undefined) => {
    if (!file) return

    if (!markerIsImageAllowed(file.type)) {
      setError('markerType')
      return
    }

    if (file.size > MARKER_MAX_BYTES) {
      setError('markerTooLarge')
      return
    }

    setCustomFile(file)
    setDraft((current) => ({ ...current, preset: 'custom_png' }))
    setError(null)
    setNotice(null)
  }

  const handleSave = async () => {
    if (!user) return

    if (draft.preset === 'custom_png' && !customFile && !draft.customPath) {
      setError('markerCustomRequired')
      return
    }

    setBusy(true)
    setError(null)
    setNotice(null)

    let uploadedPath: string | null = null
    const oldPath = saved.settings.customPath

    try {
      let next = draft

      if (customFile) {
        const uploaded = await uploadMarkerImage(user.id, customFile)
        uploadedPath = uploaded.path
        next = {
          ...draft,
          preset: 'custom_png',
          customPath: uploaded.path,
        }
      }

      await updateSettings.mutateAsync(next)

      if (oldPath && oldPath !== next.customPath) {
        void removeMarkerImage(user.id, oldPath)
      }

      setDraft(next)
      setCustomFile(null)
      setNotice('settings:markerSaved')
    } catch (problem) {
      if (uploadedPath) {
        void removeMarkerImage(user.id, uploadedPath)
      }
      setError(errorKey(problem))
    } finally {
      setBusy(false)
    }
  }

  const restoreDefaults = () => {
    setDraft({ ...DEFAULT_MARKER_SETTINGS })
    setCustomFile(null)
    setError(null)
    setNotice(null)
  }

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-5xl">
        <Link
          to="/map"
          className="inline-block text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('auth:backToMap')}
        </Link>

        <header className="mt-4">
          <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            Nortia
          </p>
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('settings:markerTitle')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('settings:markerSubtitle')}
          </p>
        </header>

        <SettingsNav />

        <div className="mt-6 grid gap-5">
          {!ready ? (
            <p
              role="status"
              className="rounded-xl border border-map-border bg-map-elevated px-4 py-3 text-base leading-snug text-map-muted"
            >
              {t('settings:markerLoading')}
            </p>
          ) : null}
          {saved.error ? <FormAlert message={t('settings:markerLoadError')} /> : null}
          {error ? <FormAlert message={t(`settings:${error}`)} /> : null}
          {notice ? (
            <p
              role="status"
              className="rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-base leading-snug text-success"
            >
              {t(notice)}
            </p>
          ) : null}

          <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-title font-semibold leading-tight">
                  {t('settings:markerPreviewTitle')}
                </h2>
                <div className="flex rounded-lg border border-map-border p-1">
                  <button
                    type="button"
                    onClick={() => setPreviewNight(false)}
                    aria-pressed={!previewNight}
                    className={`min-h-11 rounded-md px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                      !previewNight
                        ? 'bg-mercedes-accent text-accent-contrast'
                        : 'text-map-muted hover:text-map-text'
                    }`}
                  >
                    {t('settings:markerPreviewDay')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewNight(true)}
                    aria-pressed={previewNight}
                    className={`min-h-11 rounded-md px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                      previewNight
                        ? 'bg-mercedes-accent text-accent-contrast'
                        : 'text-map-muted hover:text-map-text'
                    }`}
                  >
                    {t('settings:markerPreviewNight')}
                  </button>
                </div>
              </div>

              <div
                className={`relative mt-4 min-h-[18rem] overflow-hidden rounded-xl border border-map-border ${
                  previewNight ? 'bg-[#0b1a2b]' : 'bg-[#e8e6df]'
                }`}
              >
                <div
                  aria-hidden="true"
                  className={`absolute inset-0 ${
                    previewNight
                      ? 'bg-[radial-gradient(circle_at_35%_30%,#1b3549_0,#0b1a2b_62%)]'
                      : 'bg-[radial-gradient(circle_at_35%_30%,#ffffff_0,#e8e6df_62%)]'
                  }`}
                />
                <div
                  aria-hidden="true"
                  className={`absolute left-[-10%] top-[54%] h-10 w-[120%] -rotate-12 rounded-full ${
                    previewNight ? 'bg-[#223242]' : 'bg-[#c9c5b9]'
                  }`}
                />
                <div
                  aria-hidden="true"
                  className={`absolute left-[8%] top-[64%] h-1.5 w-[100%] -rotate-12 ${
                    previewNight ? 'bg-[#f2c200]/80' : 'bg-[#c8b878]'
                  }`}
                />
                <div className="absolute inset-0 grid place-items-center">
                  <div data-testid="marker-preview" className="scale-[1.65]">
                    <MarkerVisual
                      settings={previewSettings}
                      imageUrl={previewImage}
                      bearing={35}
                      accuracy={18}
                      night={previewNight}
                    />
                  </div>
                </div>
              </div>

              <p className="mt-3 text-sm leading-snug text-map-muted">
                {t('settings:markerPreviewNote')}
              </p>
            </section>

            <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
              <h2 className="text-title font-semibold leading-tight">
                {t('settings:markerPresetTitle')}
              </h2>
              <p className="mt-2 text-base leading-relaxed text-map-muted">
                {t('settings:markerPresetBody')}
              </p>

              <div
                role="radiogroup"
                aria-label={t('settings:markerPresetTitle')}
                className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3"
              >
                {MARKER_PRESET_DEFINITIONS.map((preset) => {
                  const selected = draft.preset === preset.value
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={!ready}
                      onClick={() => selectPreset(preset.value)}
                      className={`min-h-28 rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 ${
                        selected
                          ? 'border-mercedes-accent bg-map-primary-strong'
                          : 'border-map-border bg-map-primary hover:border-mercedes-blue-gray'
                      }`}
                    >
                      <span className="flex h-12 items-center justify-center">
                        <img
                          src={preset.asset}
                          alt=""
                          className="max-h-14 max-w-14 object-contain"
                        />
                      </span>
                      <span className="mt-2 block text-sm font-semibold text-map-text">
                        {t(`settings:${preset.labelKey}`)}
                      </span>
                    </button>
                  )
                })}

                <button
                  type="button"
                  role="radio"
                  aria-checked={draft.preset === 'custom_png'}
                  disabled={!ready}
                  onClick={() => selectPreset('custom_png')}
                  className={`min-h-28 rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 ${
                    draft.preset === 'custom_png'
                      ? 'border-mercedes-accent bg-map-primary-strong'
                      : 'border-map-border bg-map-primary hover:border-mercedes-blue-gray'
                  }`}
                >
                  <span className="flex h-12 items-center justify-center">
                    {previewImage ? (
                      <img
                        src={previewImage}
                        alt=""
                        className="max-h-14 max-w-14 object-contain"
                      />
                    ) : (
                      <ImagePlus aria-hidden="true" size={28} className="text-map-muted" />
                    )}
                  </span>
                  <span className="mt-2 block text-sm font-semibold text-map-text">
                    {t('settings:markerPresetCustom')}
                  </span>
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/webp"
                aria-label={t('settings:markerUpload')}
                className="sr-only"
                onChange={(event) => {
                  handleFile(event.target.files?.[0])
                  event.target.value = ''
                }}
              />
              <button
                type="button"
                disabled={!ready}
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Upload aria-hidden="true" size={18} />
                {t('settings:markerUpload')}
              </button>
              <p className="mt-2 text-sm leading-snug text-map-muted">
                {t('settings:markerUploadHint')}
              </p>
              {customFile ? (
                <p className="mt-2 text-sm text-mercedes-accent">
                  {t('settings:markerFileReady', {
                    name: customFile.name,
                    size: Math.ceil(customFile.size / 1024),
                    kind: fileExtension(customFile),
                  })}
                </p>
              ) : null}
            </section>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
              <h2 className="text-title font-semibold leading-tight">
                {t('settings:markerAnchorTitle')}
              </h2>
              <p className="mt-2 text-base leading-relaxed text-map-muted">
                {t('settings:markerAnchorBody')}
              </p>
              <div
                role="radiogroup"
                aria-label={t('settings:markerAnchorTitle')}
                className="mt-4 grid gap-2"
              >
                {ANCHOR_OPTIONS.map((option) => {
                  const selected = draft.anchor === option.value
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={!ready}
                      onClick={() => update('anchor', option.value)}
                      className={`flex min-h-11 items-center justify-between rounded-lg border px-3 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 ${
                        selected
                          ? 'border-mercedes-accent bg-map-primary-strong text-map-text'
                          : 'border-map-border bg-map-primary text-map-muted hover:border-mercedes-blue-gray'
                      }`}
                    >
                      <span>{t(`settings:${option.key}`)}</span>
                      <span aria-hidden="true" className={selected ? 'text-mercedes-accent' : ''}>
                        {selected ? '●' : '○'}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>

            <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-title font-semibold leading-tight">
                  {t('settings:markerScaleTitle')}
                </h2>
                <span className="text-2xl font-semibold text-mercedes-accent">
                  {draft.scale.toFixed(1)}×
                </span>
              </div>
              <p className="mt-2 text-base leading-relaxed text-map-muted">
                {t('settings:markerScaleBody')}
              </p>
              <label className="mt-5 block">
                <span className="sr-only">{t('settings:markerScaleTitle')}</span>
                <input
                  type="range"
                  min={MARKER_MIN_SCALE}
                  max={MARKER_MAX_SCALE}
                  step={0.1}
                  value={draft.scale}
                  disabled={!ready}
                  onChange={(event) =>
                    update('scale', Number(event.target.value))
                  }
                  aria-valuetext={`${draft.scale.toFixed(1)}x`}
                  className="h-3 w-full cursor-pointer accent-mercedes-accent disabled:cursor-not-allowed disabled:opacity-50"
                />
              </label>
              <div className="mt-2 flex justify-between text-xs text-map-muted">
                <span>0.6×</span>
                <span>1.0×</span>
                <span>1.6×</span>
              </div>
            </section>

            <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
              <h2 className="text-title font-semibold leading-tight">
                {t('settings:markerRotationTitle')}
              </h2>
              <p className="mt-2 text-base leading-relaxed text-map-muted">
                {t('settings:markerRotationBody')}
              </p>
              <label className="mt-5 flex min-h-12 cursor-pointer items-center justify-between gap-4">
                <span className="inline-flex items-center gap-2 text-base font-semibold text-map-text">
                  <RotateCw aria-hidden="true" size={20} className="text-mercedes-accent" />
                  {t('settings:markerRotationToggle')}
                </span>
                <input
                  type="checkbox"
                  checked={draft.rotation}
                  disabled={!ready}
                  onChange={(event) => update('rotation', event.target.checked)}
                  className="size-6 shrink-0 accent-mercedes-accent disabled:cursor-not-allowed disabled:opacity-50"
                />
              </label>
              <p className="mt-3 text-sm leading-snug text-map-muted">
                {t('settings:markerRotationHint')}
              </p>
            </section>
          </div>

          <section className="rounded-2xl border border-map-border bg-map-elevated p-5 text-sm leading-snug text-map-muted shadow-panel sm:p-6">
            <p>{t('settings:markerPrivacyNote')}</p>
          </section>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={primaryButtonClass}
              onClick={() => void handleSave()}
              disabled={busy || !ready}
            >
              {busy
                ? t('settings:markerSaving')
                : updateSettings.isPending
                  ? t('settings:markerSaving')
                  : t('settings:markerSave')}
            </button>
            <button
              type="button"
              onClick={restoreDefaults}
              disabled={!ready}
              className="min-h-12 rounded-lg border border-map-border px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t('settings:markerRestore')}
            </button>
          </div>
        </div>
      </div>
    </main>
  )
}
