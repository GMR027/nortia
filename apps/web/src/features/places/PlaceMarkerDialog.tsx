import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { ImagePlus, LoaderCircle, Trash2, Upload, X } from 'lucide-react'
import { FormAlert } from '../auth/FormAlert'
import {
  MarkerImageError,
  prepareMarkerImage,
  type PreparedMarkerImage,
} from '../marker/image'
import { POI_ICONS, getPOIIcon } from '../pois/icons'
import type { POICategory } from '../pois/types'
import { categoryName } from '../pois/categories'
import { PlaceError, placeErrorKey } from './errors'
import {
  MAX_PLACE_MARKER_NAME_LENGTH,
  MAX_PLACE_MARKERS,
  useCreatePlaceMarker,
  useMarkerImageDisplayUrl,
  useUpdatePlaceMarker,
} from './markerCategories'

const inputClass =
  'mt-2 min-h-12 w-full rounded-lg border border-map-border bg-map-primary px-4 text-base text-map-text placeholder:text-map-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

const labelClass = 'block text-base font-semibold text-map-text'

type PlaceMarkerDialogProps = {
  open: boolean
  marker: POICategory | null
  personalCount: number
  onClose: () => void
  onSaved: (marker: POICategory) => void
}

function markerErrorKey(error: unknown, action: 'save' | 'load'): string {
  if (error instanceof MarkerImageError) return error.code
  if (error instanceof PlaceError) {
    if (error.code === 'saveError') return 'markerSaveError'
    if (error.code === 'loadError') return 'markerLoadError'
    return error.code
  }
  const fallback = action === 'load' ? 'markerLoadError' : 'markerSaveError'
  return placeErrorKey(error, fallback)
}

export function PlaceMarkerDialog({
  open,
  marker,
  personalCount,
  onClose,
  onSaved,
}: PlaceMarkerDialogProps) {
  const { t } = useTranslation('places')
  const { locale } = useLocale()
  const createMutation = useCreatePlaceMarker()
  const updateMutation = useUpdatePlaceMarker()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [name, setName] = useState('')
  const [icon, setIcon] = useState('map-pin')
  const [prepared, setPrepared] = useState<PreparedMarkerImage | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [removeImage, setRemoveImage] = useState(false)
  const [preparing, setPreparing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const savedImageUrl = useMarkerImageDisplayUrl(
    marker && !removeImage ? marker.image_path : null,
  )
  const imageUrl = previewUrl ?? savedImageUrl
  const SelectedIcon = getPOIIcon(icon)

  useEffect(() => {
    if (!open) return
    setName(marker ? categoryName(marker, locale) : '')
    setIcon(marker?.icon && POI_ICONS[marker.icon] ? marker.icon : 'map-pin')
    setPrepared(null)
    setRemoveImage(false)
    setPreparing(false)
    setBusy(false)
    setError(null)
  }, [locale, marker, open])

  useEffect(() => {
    if (!prepared) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(prepared.blob)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [prepared])

  useEffect(() => {
    if (!open) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy && !preparing) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onClose, open, preparing])

  if (!open) return null

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setError(null)
    setPreparing(true)
    try {
      setPrepared(await prepareMarkerImage(file))
      setRemoveImage(false)
    } catch (problem) {
      setError(markerErrorKey(problem, 'save'))
    } finally {
      setPreparing(false)
    }
  }

  const handleRemoveImage = () => {
    setPrepared(null)
    setRemoveImage(true)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)

    const cleanName = name.trim()
    if (!cleanName) {
      setError('markerNameRequired')
      return
    }
    if (cleanName.length > MAX_PLACE_MARKER_NAME_LENGTH) {
      setError('markerNameTooLong')
      return
    }
    if (!marker && personalCount >= MAX_PLACE_MARKERS) {
      setError('markerLimit')
      return
    }

    setBusy(true)
    try {
      const saved = marker
        ? await updateMutation.mutateAsync({
            marker,
            input: {
              name: cleanName,
              icon,
              image: prepared,
              removeImage: !prepared && removeImage,
            },
          })
        : await createMutation.mutateAsync({
            name: cleanName,
            icon,
            image: prepared,
          })
      onSaved(saved)
      onClose()
    } catch (problem) {
      setError(markerErrorKey(problem, 'save'))
    } finally {
      setBusy(false)
    }
  }

  const errorText = error
    ? t(`validation.${error}`, { defaultValue: t('validation.markerSaveError') })
    : null

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-map-ink/80 px-4 py-8">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="place-marker-dialog-title"
        className="max-h-full w-full max-w-lg overflow-y-auto rounded-2xl border border-map-border bg-map-elevated p-6 text-map-text shadow-panel"
      >
        <div className="flex items-start justify-between gap-3">
          <h2
            id="place-marker-dialog-title"
            className="text-title font-semibold leading-tight"
          >
            {marker ? t('markers.editTitle') : t('markers.createTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy || preparing}
            aria-label={t('detail.close')}
            className="grid size-10 shrink-0 place-items-center rounded-lg border border-map-border text-map-muted hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} className="mt-5 grid gap-5">
          {errorText ? <FormAlert message={errorText} /> : null}

          <label className="block">
            <span className={labelClass}>{t('markers.nameLabel')}</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('markers.namePlaceholder')}
              maxLength={MAX_PLACE_MARKER_NAME_LENGTH}
              className={inputClass}
              autoComplete="off"
              autoFocus
            />
          </label>

          <div>
            <span className={labelClass}>{t('markers.iconLabel')}</span>
            <div
              role="group"
              aria-label={t('markers.iconLabel')}
              className="mt-2 grid grid-cols-5 gap-2 sm:grid-cols-7"
            >
              {Object.entries(POI_ICONS).map(([key, Icon]) => {
                const selected = icon === key
                const label = t(`markerIcons.${key}`, { defaultValue: key })
                return (
                  <button
                    key={key}
                    type="button"
                    aria-label={label}
                    title={label}
                    aria-pressed={selected}
                    onClick={() => setIcon(key)}
                    className={`grid aspect-square place-items-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                      selected
                        ? 'border-mercedes-accent bg-mercedes-accent/15 text-mercedes-accent'
                        : 'border-map-border bg-map-primary text-map-muted hover:border-mercedes-blue-gray hover:text-map-text'
                    }`}
                  >
                    <Icon aria-hidden="true" size={22} strokeWidth={2.2} />
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <span className={labelClass}>{t('markers.imageLabel')}</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/webp"
              aria-label={t('markers.imageUpload')}
              className="sr-only"
              onChange={(event) => void handleFile(event)}
            />

            <div className="mt-2 flex items-center gap-4 rounded-xl border border-map-border bg-map-primary p-3">
              <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-mercedes-accent bg-map-elevated">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt={t('markers.imageAlt')}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <SelectedIcon
                    aria-hidden="true"
                    size={34}
                    strokeWidth={2.2}
                    className="text-mercedes-accent"
                  />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-sm leading-snug text-map-muted">
                  {t('markers.imageHelp')}
                </p>
                <p className="mt-1 text-xs leading-snug text-map-muted/80">
                  {t('markers.imageSpecs')}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={busy || preparing}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-map-border bg-map-elevated px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {preparing ? (
                      <LoaderCircle
                        aria-hidden="true"
                        size={16}
                        className="animate-spin"
                      />
                    ) : imageUrl ? (
                      <Upload aria-hidden="true" size={16} />
                    ) : (
                      <ImagePlus aria-hidden="true" size={16} />
                    )}
                    {preparing
                      ? t('markers.imagePreparing')
                      : imageUrl
                        ? t('markers.imageReplace')
                        : t('markers.imageUpload')}
                  </button>

                  {imageUrl ? (
                    <button
                      type="button"
                      onClick={handleRemoveImage}
                      disabled={busy || preparing}
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-map-border bg-map-elevated px-3 text-sm font-semibold text-map-muted transition-colors hover:border-danger/60 hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Trash2 aria-hidden="true" size={16} />
                      {t('markers.imageRemove')}
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy || preparing}
              className="min-h-12 rounded-lg border border-map-border bg-map-primary px-5 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60"
            >
              {t('form.cancel')}
            </button>
            <button
              type="submit"
              disabled={busy || preparing}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? t('markers.saving') : t('markers.save')}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
