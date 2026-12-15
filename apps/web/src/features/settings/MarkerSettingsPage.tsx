import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ImagePlus, RotateCcw, RotateCw } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { MARKER_PRESET_DEFINITIONS } from '../marker/presets'
import {
  DEFAULT_MARKER_SETTINGS,
  MARKER_MAX_SCALE,
  MARKER_MIN_SCALE,
  type MarkerAnchor,
  type MarkerPreset,
  type MarkerSettings,
} from '../marker/types'
import type { PreparedMarkerImage } from '../marker/image'
import {
  MarkerImageError,
  removeMarkerImage,
  uploadMarkerImage,
  useMarkerSettings,
  useUpdateMarkerSettings,
} from '../marker/useMarkerSettings'
import { CustomMarkerUpload } from './CustomMarkerUpload'
import { MarkerLivePreview } from './MarkerLivePreview'
import {
  primaryButtonClass,
  secondaryButtonClass,
  SettingsHeader,
  SettingsNotice,
  SettingsSection,
} from './SettingsUI'

const ANCHOR_OPTIONS: Array<{ value: MarkerAnchor; key: string }> = [
  { value: 'center', key: 'markerAnchorCenter' },
  { value: 'top', key: 'markerAnchorTop' },
  { value: 'bottom', key: 'markerAnchorBottom' },
]

const IMAGE_ERRORS = new Set([
  'markerType',
  'markerTooLarge',
  'markerDimensions',
  'markerEmpty',
  'markerDecode',
  'markerEncode',
  'markerUploadError',
])

function errorKey(error: unknown): string {
  if (error instanceof MarkerImageError && IMAGE_ERRORS.has(error.code)) {
    return error.code
  }

  return 'markerSaveError'
}

export function MarkerSettingsPage() {
  const { t } = useTranslation(['settings', 'auth'])
  const { user } = useAuth()
  const saved = useMarkerSettings()
  const updateSettings = useUpdateMarkerSettings()
  const [draft, setDraft] = useState<MarkerSettings>(saved.settings)
  const [prepared, setPrepared] = useState<PreparedMarkerImage | null>(null)
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const lastSavedRef = useRef(JSON.stringify(saved.settings))
  const ready = !saved.loading

  useEffect(() => {
    if (saved.loading) return

    const serialized = JSON.stringify(saved.settings)
    if (serialized === lastSavedRef.current) return
    lastSavedRef.current = serialized

    if (!prepared) setDraft(saved.settings)
  }, [prepared, saved.loading, saved.settings])

  useEffect(() => {
    if (!pendingPreviewUrl) return
    return () => URL.revokeObjectURL(pendingPreviewUrl)
  }, [pendingPreviewUrl])

  const previewImage = pendingPreviewUrl ?? saved.imageUrl
  const hasCustomImage = Boolean(
    pendingPreviewUrl || saved.settings.customPath,
  )

  const update = <K extends keyof MarkerSettings>(
    key: K,
    value: MarkerSettings[K],
  ) => {
    setDraft((current) => ({ ...current, [key]: value }))
    setNotice(null)
    setError(null)
  }

  const discardPending = () => {
    setPrepared(null)
    setPendingPreviewUrl(null)
  }

  const clearPending = () => {
    discardPending()
    if (!saved.settings.customPath) {
      setDraft((current) => ({ ...current, preset: 'arrow_red' }))
    }
  }

  const selectPreset = (preset: MarkerPreset) => {
    if (preset !== 'custom_png') {
      clearPending()
      setDraft((current) => ({ ...current, preset }))
      setNotice(null)
      setError(null)
      return
    }

    setDraft((current) => ({ ...current, preset }))
    setNotice(null)
    setError(null)
  }

  const handlePrepared = (image: PreparedMarkerImage) => {
    setPrepared(image)
    setPendingPreviewUrl(URL.createObjectURL(image.blob))
    setDraft((current) => ({ ...current, preset: 'custom_png' }))
    setError(null)
    setNotice(null)
  }

  const handleDeleteImage = async () => {
    if (!user) return

    setError(null)
    setNotice(null)

    try {
      await removeMarkerImage(user.id, saved.settings.customPath)
      const next: MarkerSettings = {
        ...saved.settings,
        preset: 'arrow_red',
        customPath: null,
      }
      await updateSettings.mutateAsync(next)
      discardPending()
      setDraft(next)
      setNotice('settings:markerImageDeleted')
    } catch {
      setError('markerImageDeleteError')
    }
  }

  const handleSave = async () => {
    if (!user) return

    if (draft.preset === 'custom_png' && !prepared && !draft.customPath) {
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

      if (prepared) {
        const uploaded = await uploadMarkerImage(user.id, prepared)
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

      discardPending()
      setDraft(next)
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
    discardPending()
    setDraft({
      ...DEFAULT_MARKER_SETTINGS,
      customPath: saved.settings.customPath,
    })
    setError(null)
    setNotice('settings:markerRestoreNotice')
  }

  return (
    <main className="text-map-text">
      <div className="mx-auto w-full max-w-5xl">
        <SettingsHeader
          title={t('settings:markerTitle')}
          subtitle={t('settings:markerSubtitle')}
        />

        <div className="mt-6 grid gap-5">
          {!ready ? (
            <p
              role="status"
              className="rounded-xl border border-map-border bg-map-elevated px-4 py-3 text-base leading-snug text-map-muted"
            >
              {t('settings:markerLoading')}
            </p>
          ) : null}
          {saved.error ? (
            <SettingsNotice tone="error">
              {t('settings:markerLoadError')}
            </SettingsNotice>
          ) : null}
          {error ? (
            <SettingsNotice tone="error">
              {t(`settings:${error}`)}
            </SettingsNotice>
          ) : null}
          {notice ? (
            <SettingsNotice>{t(notice)}</SettingsNotice>
          ) : null}

          <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <MarkerLivePreview settings={draft} imageUrl={previewImage} />

            <SettingsSection
              title={t('settings:markerPresetTitle')}
              description={t('settings:markerPresetBody')}
            >
              <div
                role="radiogroup"
                aria-label={t('settings:markerPresetTitle')}
                className="grid grid-cols-2 gap-3 sm:grid-cols-3"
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
                      className={`rounded-xl border p-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 ${
                        selected
                          ? 'border-mercedes-accent bg-map-primary-strong'
                          : 'border-map-border bg-map-primary hover:border-mercedes-blue-gray'
                      }`}
                    >
                      <span className="mx-auto grid size-16 place-items-center rounded-lg bg-map-paper p-1">
                        <img
                          src={preset.asset}
                          alt=""
                          className="size-14 object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.28)]"
                        />
                      </span>
                      <span className="mt-2 block truncate text-center text-sm font-semibold text-map-text">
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
                  className={`rounded-xl border p-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 ${
                    draft.preset === 'custom_png'
                      ? 'border-mercedes-accent bg-map-primary-strong'
                      : 'border-map-border bg-map-primary hover:border-mercedes-blue-gray'
                  }`}
                >
                  <span className="mx-auto grid size-16 place-items-center rounded-lg bg-map-paper p-1">
                    {previewImage ? (
                      <img
                        src={previewImage}
                        alt=""
                        className="size-14 object-contain"
                      />
                    ) : (
                      <ImagePlus
                        aria-hidden="true"
                        size={26}
                        className="text-map-muted"
                      />
                    )}
                  </span>
                  <span className="mt-2 block truncate text-center text-sm font-semibold text-map-text">
                    {t('settings:markerPresetCustom')}
                  </span>
                </button>
              </div>

              {!hasCustomImage ? (
                <p className="mt-4 text-sm leading-snug text-map-muted">
                  {t('settings:markerPresetCustomHint')}
                </p>
              ) : null}
            </SettingsSection>
          </div>

          <SettingsSection
            title={t('settings:markerUploadTitle')}
            description={t('settings:markerUploadBody')}
          >
            <CustomMarkerUpload
              savedImageUrl={saved.imageUrl}
              savedImagePath={saved.settings.customPath}
              pendingPreviewUrl={pendingPreviewUrl}
              prepared={prepared}
              disabled={!ready || busy}
              onPrepared={handlePrepared}
              onClearPending={clearPending}
              onDelete={handleDeleteImage}
            />
          </SettingsSection>

          <div className="grid gap-5 lg:grid-cols-3">
            <SettingsSection
              title={t('settings:markerAnchorTitle')}
              description={t('settings:markerAnchorBody')}
            >
              <div
                role="radiogroup"
                aria-label={t('settings:markerAnchorTitle')}
                className="grid gap-2"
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
                      <span
                        aria-hidden="true"
                        className={selected ? 'text-mercedes-accent' : ''}
                      >
                        {selected ? '●' : '○'}
                      </span>
                    </button>
                  )
                })}
              </div>
            </SettingsSection>

            <SettingsSection
              title={t('settings:markerScaleTitle')}
              description={t('settings:markerScaleBody')}
            >
              <div className="flex items-center gap-4">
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
                  aria-label={t('settings:markerScaleTitle')}
                  aria-valuetext={`${draft.scale.toFixed(1)}x`}
                  className="h-3 w-full cursor-pointer accent-mercedes-accent disabled:cursor-not-allowed disabled:opacity-50"
                />
                <span className="min-w-16 shrink-0 text-right text-2xl font-semibold text-mercedes-accent">
                  {draft.scale.toFixed(1)}×
                </span>
              </div>
              <div className="mt-2 flex justify-between text-xs text-map-muted">
                <span>0.5×</span>
                <span>1.0×</span>
                <span>2.0×</span>
              </div>
            </SettingsSection>

            <SettingsSection
              title={t('settings:markerRotationTitle')}
              description={t('settings:markerRotationBody')}
            >
              <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4">
                <span className="inline-flex items-center gap-2 text-base font-semibold text-map-text">
                  <RotateCw
                    aria-hidden="true"
                    size={20}
                    className="text-mercedes-accent"
                  />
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
            </SettingsSection>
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
              className={secondaryButtonClass}
            >
              <RotateCcw aria-hidden="true" size={18} />
              {t('settings:markerRestore')}
            </button>
          </div>
        </div>
      </div>
    </main>
  )
}
