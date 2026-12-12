import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import { FormAlert } from '../auth/FormAlert'
import { useOfflinePlaces } from '../places/OfflinePlacesContext'
import { SettingsNav } from '../settings/SettingsNav'
import { supabase } from '../../lib/supabase'

const primaryButtonClass =
  'min-h-12 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const secondaryButtonClass =
  'min-h-12 rounded-lg border border-map-border bg-map-primary px-5 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const dangerButtonClass =
  'min-h-12 rounded-lg border border-danger/60 bg-danger/10 px-5 text-base font-semibold text-danger transition-colors hover:bg-danger/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

type ExportResult = {
  url: string
  sizeBytes: number
  expiresAt: string
  photos?: number
  missingPhotos?: number
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

async function functionErrorKey(
  error: unknown,
  fallback: 'settings:exportError' | 'settings:deleteError',
): Promise<string> {
  const context = (error as { context?: Response } | null)?.context
  if (context) {
    try {
      const body = (await context.clone().json()) as { error?: string }
      if (body.error === 'export_too_large') return 'settings:exportTooLarge'
      if (body.error === 'export_failed' || body.error === 'export_preparing') {
        return 'settings:exportError'
      }
      if (body.error === 'delete_failed' || body.error === 'storage_cleanup_failed') {
        return 'settings:deleteError'
      }
    } catch {
      // El cuerpo no era JSON; usamos el mensaje amable genérico.
    }
  }

  return fallback
}

function DeleteDialog({
  title,
  body,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  title: string
  body: string
  confirmLabel: string
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation('common')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onCancel()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onCancel])

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-map-ink/80 px-5 py-10">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-account-title"
        className="w-full max-w-md rounded-2xl border border-danger/50 bg-map-elevated p-6 text-map-text shadow-panel"
      >
        <h2 id="delete-account-title" className="text-title font-semibold leading-tight">
          {title}
        </h2>
        <p className="mt-3 text-body leading-relaxed text-map-muted">{body}</p>
        <div className="mt-6 grid gap-3">
          <button
            type="button"
            className={dangerButtonClass}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? t('loading') : confirmLabel}
          </button>
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={onCancel}
            disabled={busy}
          >
            {t('cancel')}
          </button>
        </div>
      </section>
    </div>
  )
}

export function DangerZonePage() {
  const { t, i18n } = useTranslation(['settings', 'auth', 'common', 'errors'])
  const { user, clearSession } = useAuth()
  const {
    clearLocalData,
    pendingCount,
    pendingPhotoCount,
    pendingTrackCount,
  } = useOfflinePlaces()
  const navigate = useNavigate()

  const [exporting, setExporting] = useState(false)
  const [exported, setExported] = useState<ExportResult | null>(null)
  const [typedConfirmation, setTypedConfirmation] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!user) return null

  const handleExport = async () => {
    setError(null)
    setExporting(true)

    try {
      const { data, error: exportError } = await supabase.functions.invoke<ExportResult>(
        'export-data',
        { method: 'POST', body: {} },
      )

      if (exportError || !data?.url) {
        setError(await functionErrorKey(exportError, 'settings:exportError'))
        return
      }

      setExported(data)
    } catch (exportError) {
      setError(await functionErrorKey(exportError, 'settings:exportError'))
    } finally {
      setExporting(false)
    }
  }

  const handleDelete = async () => {
    setError(null)
    setDeleting(true)

    try {
      const { data, error: deleteError } = await supabase.functions.invoke<{
        deleted?: boolean
      }>('delete-account', { method: 'POST', body: {} })

      if (deleteError || !data?.deleted) {
        setError(await functionErrorKey(deleteError, 'settings:deleteError'))
        setDeleting(false)
        setConfirmOpen(false)
        return
      }

      await clearLocalData().catch(() => undefined)
      window.sessionStorage.setItem('nortia.authNotice', 'accountDeleted')
      clearSession()
      navigate('/login', { replace: true })
    } catch (deleteError) {
      setError(await functionErrorKey(deleteError, 'settings:deleteError'))
      setDeleting(false)
      setConfirmOpen(false)
    }
  }

  const canDelete = typedConfirmation === 'ELIMINAR' && !deleting
  const expires = exported
    ? new Intl.DateTimeFormat(i18n.language, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(exported.expiresAt))
    : null

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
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
            {t('settings:dangerTitle')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('settings:dangerSubtitle')}
          </p>
        </header>

        <SettingsNav />

        <div className="mt-6 grid gap-5">
          {error ? <FormAlert message={t(error)} /> : null}

          <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
            <h2 className="text-title font-semibold leading-tight">
              {t('settings:exportTitle')}
            </h2>
            <p className="mt-2 text-body leading-relaxed text-map-muted">
              {t('settings:exportBody')}
            </p>

            {exported ? (
              <div className="mt-5 rounded-xl border border-success/40 bg-success/10 p-4">
                <p className="text-body font-semibold text-success">
                  {t('settings:exportReady')}
                </p>
                <p className="mt-1 text-base leading-snug text-map-muted">
                  {formatBytes(exported.sizeBytes)}
                </p>
                <p className="mt-1 text-base leading-snug text-map-muted">
                  {t('settings:exportExpires', { date: expires })}
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <a
                    href={exported.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className={primaryButtonClass}
                  >
                    {t('settings:exportDownload')}
                  </a>
                  <button
                    type="button"
                    className={secondaryButtonClass}
                    onClick={() => void handleExport()}
                    disabled={exporting}
                  >
                    {exporting ? t('settings:exporting') : t('settings:exportAgain')}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className={`${secondaryButtonClass} mt-5`}
                onClick={() => void handleExport()}
                disabled={exporting}
              >
                {exporting ? t('settings:exporting') : t('settings:exportButton')}
              </button>
            )}
          </section>

          <section className="rounded-2xl border border-danger/50 bg-map-elevated p-5 shadow-panel sm:p-6">
            <h2 className="text-title font-semibold leading-tight text-danger">
              {t('settings:deleteTitle')}
            </h2>
            <p className="mt-2 text-body leading-relaxed text-map-muted">
              {t('settings:deleteBody')}
            </p>
            <p className="mt-3 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-base leading-snug text-warning">
              {t('settings:deleteRecommendation')}
            </p>

            {pendingCount > 0 ? (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-base leading-snug text-danger"
              >
                {t('settings:deletePendingWarning', {
                  count: pendingCount,
                  photos: pendingPhotoCount,
                  tracks: pendingTrackCount,
                })}
              </p>
            ) : null}

            <label htmlFor="delete-confirmation" className="mt-5 block text-body font-medium">
              {t('settings:deleteTypeLabel')}
            </label>
            <input
              id="delete-confirmation"
              type="text"
              value={typedConfirmation}
              onChange={(event) => setTypedConfirmation(event.target.value.toUpperCase())}
              autoComplete="off"
              disabled={deleting}
              className="mt-2 min-h-12 w-full rounded-lg border border-danger/50 bg-map-primary-strong px-4 py-3 text-base uppercase tracking-wider text-map-text placeholder:text-map-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
              placeholder="ELIMINAR"
            />
            {typedConfirmation && typedConfirmation !== 'ELIMINAR' ? (
              <p className="mt-2 text-base leading-snug text-danger">
                {t('settings:deleteExact')}
              </p>
            ) : null}

            <button
              type="button"
              className={`${dangerButtonClass} mt-4 w-full`}
              onClick={() => setConfirmOpen(true)}
              disabled={!canDelete}
            >
              {deleting ? t('settings:deleting') : t('settings:deleteButton')}
            </button>
          </section>
        </div>
      </div>

      {confirmOpen ? (
        <DeleteDialog
          title={t('settings:deleteConfirmTitle')}
          body={t('settings:deleteConfirmBody')}
          confirmLabel={t('settings:deleteConfirmButton')}
          busy={deleting}
          onConfirm={() => void handleDelete()}
          onCancel={() => setConfirmOpen(false)}
        />
      ) : null}
    </main>
  )
}
