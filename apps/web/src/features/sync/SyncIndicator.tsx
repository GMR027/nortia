import { useState } from 'react'
import { CloudOff, CloudUpload, RefreshCw, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useOfflinePlaces } from '../places/OfflinePlacesContext'
import { useOnlineStatus } from '../offline/useOnlineStatus'

type SyncIndicatorProps = {
  className?: string
}

export function SyncIndicator({ className = '' }: SyncIndicatorProps) {
  const { t } = useTranslation(['sync', 'common'])
  const {
    drafts,
    pendingPhotoCount,
    pendingTrackCount,
    localPhotoCount,
    pendingCount,
    syncing,
    syncError,
    syncNow,
  } = useOfflinePlaces()
  const online = useOnlineStatus()
  const [open, setOpen] = useState(false)
  const [working, setWorking] = useState(false)

  if (!pendingCount && !syncing) return null

  const label = syncing
    ? t('sync:syncing')
    : !online
      ? t('sync:offlinePending', { count: pendingCount })
      : t('sync:pending', { count: pendingCount })

  const handleSync = async () => {
    setWorking(true)
    try {
      await syncNow()
    } finally {
      setWorking(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('sync:title')}
        className={`inline-flex min-h-11 items-center gap-2 rounded-full border border-warning/50 bg-warning/10 px-3 text-sm font-semibold text-warning transition-colors hover:border-warning hover:bg-warning/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${className}`}
      >
        {syncing ? (
          <RefreshCw aria-hidden="true" size={16} className="animate-spin" />
        ) : online ? (
          <CloudUpload aria-hidden="true" size={16} />
        ) : (
          <CloudOff aria-hidden="true" size={16} />
        )}
        <span>{label}</span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sync-panel-title"
          className="fixed inset-0 z-50 grid place-items-center bg-map-ink/80 px-4 py-8"
        >
          <section className="w-full max-w-md rounded-2xl border border-map-border bg-map-elevated p-5 text-map-text shadow-panel sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="sync-panel-title" className="text-title font-semibold">
                  {t('sync:title')}
                </h2>
                <p className="mt-1 text-base leading-relaxed text-map-muted">
                  {t('sync:subtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t('sync:close')}
                className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-map-border bg-map-primary text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <X aria-hidden="true" size={19} />
              </button>
            </div>

            <dl className="mt-4 grid gap-2 text-base">
              <div className="flex items-center justify-between gap-3 rounded-lg bg-map-primary px-3 py-2">
                <dt>{t('sync:places')}</dt>
                <dd className="font-semibold">{drafts.length}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg bg-map-primary px-3 py-2">
                <dt>{t('sync:photos')}</dt>
                <dd className="font-semibold">{pendingPhotoCount}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg bg-map-primary px-3 py-2">
                <dt>{t('sync:tracks')}</dt>
                <dd className="font-semibold">{pendingTrackCount}</dd>
              </div>
              {localPhotoCount > 0 ? (
                <div className="flex items-center justify-between gap-3 rounded-lg bg-map-primary px-3 py-2">
                  <dt>{t('sync:localPhotos')}</dt>
                  <dd className="font-semibold">{localPhotoCount}</dd>
                </div>
              ) : null}
            </dl>

            {pendingPhotoCount > 0 ? (
              <p
                role="alert"
                className="mt-3 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-sm leading-snug text-warning"
              >
                {t('sync:warningPhotos')}
              </p>
            ) : null}

            {syncError ? (
              <p
                role="alert"
                className="mt-3 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm leading-snug text-danger"
              >
                {t('sync:error')}
              </p>
            ) : null}

            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void handleSync()}
                disabled={working || syncing || !online || pendingCount === 0}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-4 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw
                  aria-hidden="true"
                  size={18}
                  className={working || syncing ? 'animate-spin' : ''}
                />
                {t('sync:syncNow')}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="min-h-12 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {t('sync:close')}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  )
}
