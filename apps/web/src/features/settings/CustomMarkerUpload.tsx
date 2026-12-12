import { useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ImagePlus, LoaderCircle, Trash2, Upload } from 'lucide-react'
import { FormAlert } from '../auth/FormAlert'
import {
  MarkerImageError,
  prepareMarkerImage,
  type PreparedMarkerImage,
} from '../marker/image'

type CustomMarkerUploadProps = {
  savedImageUrl: string | null
  savedImagePath: string | null
  pendingPreviewUrl: string | null
  prepared: PreparedMarkerImage | null
  disabled?: boolean
  onPrepared: (image: PreparedMarkerImage) => void
  onClearPending: () => void
  onDelete: () => Promise<void>
}

function errorKey(error: unknown): string {
  if (error instanceof MarkerImageError) return error.code
  return 'markerUploadError'
}

export function CustomMarkerUpload({
  savedImageUrl,
  savedImagePath,
  pendingPreviewUrl,
  prepared,
  disabled = false,
  onPrepared,
  onClearPending,
  onDelete,
}: CustomMarkerUploadProps) {
  const { t } = useTranslation('settings')
  const inputRef = useRef<HTMLInputElement>(null)
  const [preparing, setPreparing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const previewUrl = pendingPreviewUrl ?? savedImageUrl
  const hasImage = Boolean(previewUrl)

  const openPicker = () => {
    if (disabled || preparing || deleting) return
    inputRef.current?.click()
  }

  const handleFile = async (file: File | undefined) => {
    if (!file || disabled) return

    setError(null)
    setPreparing(true)

    try {
      onPrepared(await prepareMarkerImage(file))
    } catch (problem) {
      setError(errorKey(problem))
    } finally {
      setPreparing(false)
    }
  }

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault()
    setDragActive(false)
    void handleFile(event.dataTransfer.files?.[0])
  }

  const handleDelete = async () => {
    setError(null)
    setDeleting(true)

    try {
      await onDelete()
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault()
        if (!disabled) setDragActive(true)
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/webp"
        aria-label={t('markerUpload')}
        className="sr-only"
        onChange={(event) => {
          void handleFile(event.target.files?.[0])
          event.target.value = ''
        }}
      />

      {error ? (
        <div className="mb-4">
          <FormAlert message={t(error)} />
        </div>
      ) : null}

      {!hasImage ? (
        <button
          type="button"
          onClick={openPicker}
          data-testid="marker-upload-dropzone"
          disabled={disabled || preparing}
          className={`flex min-h-48 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-5 py-8 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60 ${
            dragActive
              ? 'border-mercedes-accent bg-mercedes-accent/10'
              : 'border-map-border bg-map-primary hover:border-mercedes-blue-gray hover:bg-map-surface'
          }`}
        >
          <span className="grid size-12 place-items-center rounded-full bg-map-elevated text-mercedes-accent">
            {preparing ? (
              <LoaderCircle
                aria-hidden="true"
                size={24}
                className="animate-spin"
              />
            ) : dragActive ? (
              <ImagePlus aria-hidden="true" size={24} />
            ) : (
              <Upload aria-hidden="true" size={24} />
            )}
          </span>
          <span className="text-body font-semibold text-map-text">
            {preparing
              ? t('markerPreparing')
              : dragActive
                ? t('markerDropActive')
                : t('markerDropTitle')}
          </span>
          <span className="text-sm leading-snug text-map-muted">
            {t('markerDropBody')}
          </span>
        </button>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_11rem]">
          <div className="min-w-0">
            <div
              className="grid min-h-56 place-items-center rounded-xl border border-map-border p-4"
              style={{
                backgroundColor: 'var(--nortia-color-map-primary)',
                backgroundImage:
                  'linear-gradient(45deg, var(--nortia-color-map-elevated) 25%, transparent 25%), linear-gradient(-45deg, var(--nortia-color-map-elevated) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, var(--nortia-color-map-elevated) 75%), linear-gradient(-45deg, transparent 75%, var(--nortia-color-map-elevated) 75%)',
                backgroundSize: '18px 18px',
                backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0',
              }}
            >
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={t('markerImageAlt')}
                  className="max-h-56 max-w-full object-contain"
                />
              ) : (
                <ImagePlus
                  aria-hidden="true"
                  size={32}
                  className="text-map-muted"
                />
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
              <span className="rounded-full border border-map-border bg-map-primary px-2.5 py-1 text-map-muted">
                {prepared
                  ? t('markerPreparedInfo', {
                      width: prepared.sourceWidth,
                      height: prepared.sourceHeight,
                    })
                  : t('markerSavedImage')}
              </span>
              {prepared ? (
                <span
                  className={`rounded-full border px-2.5 py-1 ${
                    prepared.hasAlpha
                      ? 'border-success/40 bg-success/10 text-success'
                      : 'border-warning/50 bg-warning/10 text-warning'
                  }`}
                >
                  {prepared.hasAlpha
                    ? t('markerAlphaOk')
                    : t('markerAlphaWarningShort')}
                </span>
              ) : null}
            </div>

            {prepared && !prepared.hasAlpha ? (
              <p className="mt-3 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm leading-snug text-warning">
                {t('markerAlphaWarning')}
              </p>
            ) : null}

            <p className="mt-3 text-sm leading-snug text-map-muted">
              {prepared ? t('markerPendingImageNote') : t('markerSavedImageNote')}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={openPicker}
                disabled={disabled || preparing || deleting}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-map-border bg-map-primary px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
              >
                {preparing ? (
                  <LoaderCircle
                    aria-hidden="true"
                    size={17}
                    className="animate-spin"
                  />
                ) : (
                  <Upload aria-hidden="true" size={17} />
                )}
                {preparing ? t('markerPreparing') : t('markerReplaceImage')}
              </button>

              {prepared ? (
                <button
                  type="button"
                  onClick={() => {
                    setError(null)
                    onClearPending()
                  }}
                  disabled={disabled || deleting}
                  className="inline-flex min-h-11 items-center rounded-lg border border-map-border bg-map-primary px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {t('markerClearPending')}
                </button>
              ) : null}

              {savedImagePath ? (
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={disabled || deleting}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-danger/60 bg-danger/10 px-3 text-sm font-semibold text-danger transition-colors hover:bg-danger/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {deleting ? (
                    <LoaderCircle
                      aria-hidden="true"
                      size={17}
                      className="animate-spin"
                    />
                  ) : (
                    <Trash2 aria-hidden="true" size={17} />
                  )}
                  {deleting ? t('markerDeletingImage') : t('markerDeleteImage')}
                </button>
              ) : null}
            </div>
          </div>

          <aside className="rounded-xl border border-map-border bg-map-primary p-3">
            <p className="text-sm font-semibold text-map-text">
              {t('markerReferenceTitle')}
            </p>
            <div className="mt-3 grid place-items-center rounded-lg bg-map-paper p-2">
              <img
                src={previewUrl ?? ''}
                alt=""
                className="size-16 object-contain"
              />
            </div>
            <p className="mt-2 text-xs leading-snug text-map-muted">
              {t('markerReferenceBody')}
            </p>
          </aside>
        </div>
      )}

      <p className="mt-3 text-sm leading-snug text-map-muted">
        {t('markerUploadHint')}
      </p>
    </div>
  )
}
