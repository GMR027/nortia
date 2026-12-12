import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Check,
  Download,
  LoaderCircle,
  PencilRuler,
  Trash2,
  WifiOff,
} from 'lucide-react'
import { useLocale } from '@nortia/shared/i18n'
import { FormAlert } from '../auth/FormAlert'
import { useOfflineMap } from '../offline/OfflineMapContext'
import { checkDownload } from '../offline/quota'
import { formatBytes, formatPercent } from '../offline/format'
import type { OfflineRegionState } from '../offline/types'
import { ConfirmDialog } from '../places/ConfirmDialog'
import { CustomRegionPicker } from './CustomRegionPicker'
import { SettingsNav } from './SettingsNav'

const primaryButtonClass =
  'min-h-12 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const secondaryButtonClass =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const smallButtonClass =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-map-border bg-map-primary px-3 text-sm font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

type ConfirmState = {
  kind: 'download' | 'custom'
  region: OfflineRegionState
}

export function OfflineSettingsPage() {
  const { t } = useTranslation(['settings', 'auth', 'common'])
  const { locale } = useLocale()
  const {
    regions,
    loading,
    error,
    profile,
    quotaBytes,
    usedBytes,
    remainingBytes,
    activeDownloadId,
    download,
    cancelDownload,
    removeDownload,
    deleteCustomRegion,
    createCustomRegion,
    online,
  } = useOfflineMap()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const regionName = (region: OfflineRegionState) =>
    locale === 'en' ? region.name_en : region.name_es

  const profileLabel =
    profile === 'low'
      ? t('settings:offlineQuotaProfileLow')
      : profile === 'high'
        ? t('settings:offlineQuotaProfileHigh')
        : t('settings:offlineQuotaProfileMedium')

  const quotaPercent =
    quotaBytes > 0 ? Math.min(100, (usedBytes / quotaBytes) * 100) : 0

  const handleCreate = async (input: Parameters<typeof createCustomRegion>[0]) => {
    setNotice(null)
    const created = await createCustomRegion(input)
    if (created) setNotice('settings:offlineCustomSaved')
    return created
  }

  const handleConfirm = async () => {
    if (!confirm) return
    setConfirmBusy(true)
    setNotice(null)

    try {
      if (confirm.kind === 'custom') {
        const removed = await deleteCustomRegion(confirm.region)
        if (removed) setNotice('settings:offlineDeleteDone')
      } else {
        await removeDownload(confirm.region)
        setNotice('settings:offlineDeleteDone')
      }
      setConfirm(null)
    } finally {
      setConfirmBusy(false)
    }
  }

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-4xl">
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
            {t('settings:offlineTitle')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('settings:offlineSubtitle')}
          </p>
        </header>

        <SettingsNav />

        <div className="mt-6 grid gap-5">
          {!online ? (
            <p
              role="status"
              className="flex items-start gap-2 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-base leading-snug text-map-text"
            >
              <WifiOff
                aria-hidden="true"
                size={20}
                className="mt-0.5 shrink-0 text-warning"
              />
              <span>{t('settings:offlineOfflineNotice')}</span>
            </p>
          ) : null}

          {error && !(!online && error === 'settings:offlineLoadError') ? (
            <FormAlert message={t(error)} />
          ) : null}

          {notice ? (
            <p
              role="status"
              className="rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-base leading-snug text-success"
            >
              {t(notice)}
            </p>
          ) : null}

          <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-title font-semibold leading-tight">
                  {t('settings:offlineQuotaTitle')}
                </h2>
                <p className="mt-1 text-base leading-relaxed text-map-muted">
                  {t('settings:offlineQuotaBody')}
                </p>
              </div>
              <span className="rounded-full border border-map-border bg-map-primary px-3 py-1 text-sm font-semibold text-map-muted">
                {profileLabel}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-base">
              <span className="font-semibold text-map-text">
                {t('settings:offlineQuotaUsed', {
                  used: formatBytes(usedBytes),
                  total: formatBytes(quotaBytes),
                })}
              </span>
              <span className="text-map-muted">
                {t('settings:offlineQuotaRemaining', {
                  remaining: formatBytes(remainingBytes),
                })}
              </span>
            </div>

            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(quotaPercent)}
              aria-label={t('settings:offlineQuotaTitle')}
              className="mt-2 h-2.5 overflow-hidden rounded-full bg-map-primary"
            >
              <div
                className="h-full rounded-full bg-mercedes-accent transition-[width] duration-300"
                style={{ width: `${quotaPercent}%` }}
              />
            </div>

            {profile === 'low' ? (
              <p className="mt-3 text-sm leading-snug text-map-muted">
                {t('settings:offlineLowProfileNote')}
              </p>
            ) : null}
          </section>

          <section>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-title font-semibold leading-tight">
                  {t('settings:offlineRegionsTitle')}
                </h2>
                <p className="mt-1 text-base leading-relaxed text-map-muted">
                  {t('settings:offlineRegionsBody')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNotice(null)
                  setPickerOpen(true)
                }}
                disabled={!online || Boolean(activeDownloadId)}
                className={secondaryButtonClass}
              >
                <PencilRuler aria-hidden="true" size={20} />
                {t('settings:offlineDraw')}
              </button>
            </div>

            {loading && regions.length === 0 ? (
              <p className="mt-4 flex items-center gap-2 text-base text-map-muted">
                <LoaderCircle
                  aria-hidden="true"
                  size={18}
                  className={profile === 'low' ? '' : 'animate-spin'}
                />
                {t('common:loading')}
              </p>
            ) : regions.length === 0 ? (
              <p className="mt-4 rounded-xl border border-map-border bg-map-elevated px-4 py-3 text-base text-map-muted">
                {t('settings:offlineNoRegions')}
              </p>
            ) : (
              <div className="mt-4 grid gap-3">
                {regions.map((region) => {
                  const downloading =
                    region.localStatus === 'downloading' ||
                    activeDownloadId === region.id
                  const failed = region.localStatus === 'failed'
                  const usedForCheck =
                    usedBytes -
                    (region.downloaded || region.updateAvailable
                      ? region.downloadedBytes
                      : 0)
                  const check = checkDownload(
                    { size_bytes: region.estimatedBytes },
                    profile,
                    Math.max(0, usedForCheck),
                  )
                  const size = region.downloaded
                    ? region.downloadedBytes || region.estimatedBytes
                    : region.estimatedBytes
                  const isCustom = region.owner_id !== null

                  return (
                    <article
                      key={region.id}
                      className="rounded-2xl border border-map-border bg-map-elevated p-4 shadow-panel sm:p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-body font-semibold text-map-text">
                              {regionName(region)}
                            </h3>
                            {isCustom ? (
                              <span className="rounded-full bg-mercedes-accent/15 px-2 py-0.5 text-xs font-semibold text-mercedes-accent">
                                {t('settings:offlineCustomBadge')}
                              </span>
                            ) : null}
                            {region.downloaded ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-xs font-semibold text-success">
                                <Check aria-hidden="true" size={14} />
                                {t('settings:offlineDownloaded')}
                              </span>
                            ) : failed ? (
                              <span className="rounded-full bg-warning/15 px-2 py-0.5 text-xs font-semibold text-warning">
                                {t('settings:offlineFailed')}
                              </span>
                            ) : downloading ? (
                              <span className="rounded-full bg-mercedes-accent/15 px-2 py-0.5 text-xs font-semibold text-mercedes-accent">
                                {t('settings:offlineDownloading', {
                                  percent: formatPercent(region.progress),
                                })}
                              </span>
                            ) : (
                              <span className="rounded-full bg-map-primary px-2 py-0.5 text-xs font-semibold text-map-muted">
                                {t('settings:offlinePending')}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-sm text-map-muted">
                            {t('settings:offlineSize', {
                              size: formatBytes(size),
                            })}
                            {' · '}
                            {t('settings:offlineVersion', {
                              version: region.version,
                            })}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {downloading ? (
                            <button
                              type="button"
                              onClick={cancelDownload}
                              className={smallButtonClass}
                            >
                              {t('settings:offlineCancel')}
                            </button>
                          ) : region.downloaded && !region.updateAvailable ? (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirm({ kind: 'download', region })
                              }
                              className={smallButtonClass}
                            >
                              <Trash2 aria-hidden="true" size={16} />
                              {t('settings:offlineDelete')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void download(region)}
                              disabled={
                                !online ||
                                Boolean(activeDownloadId) ||
                                (!check.allowed && !region.downloaded)
                              }
                              className={primaryButtonClass}
                            >
                              <Download aria-hidden="true" size={18} />
                              {region.updateAvailable
                                ? t('settings:offlineUpdate')
                                : failed
                                  ? t('settings:offlineRetry')
                                  : t('settings:offlineDownload')}
                            </button>
                          )}

                          {isCustom && !downloading ? (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirm({ kind: 'custom', region })
                              }
                              className={smallButtonClass}
                            >
                              {t('settings:offlineDeleteCustom')}
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {downloading ? (
                        <div className="mt-3">
                          <div
                            role="progressbar"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.round(region.progress)}
                            aria-label={regionName(region)}
                            className="h-2 overflow-hidden rounded-full bg-map-primary"
                          >
                            <div
                              className="h-full rounded-full bg-mercedes-accent transition-[width] duration-200"
                              style={{ width: `${region.progress}%` }}
                            />
                          </div>
                          <p className="mt-1 text-sm text-map-muted">
                            {formatBytes(region.downloadedBytes)}
                          </p>
                        </div>
                      ) : null}

                      {!downloading &&
                      !region.downloaded &&
                      !check.allowed ? (
                        <p className="mt-2 text-sm leading-snug text-warning">
                          {check.reason === 'regionTooLarge'
                            ? t('settings:offlineRegionTooLarge')
                            : t('settings:offlineQuotaExceeded')}
                        </p>
                      ) : null}

                      {failed ? (
                        <p className="mt-2 text-sm leading-snug text-warning">
                          {t('settings:offlineDownloadError')}
                        </p>
                      ) : null}
                    </article>
                  )
                })}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-map-border bg-map-elevated p-5 text-base leading-relaxed text-map-muted shadow-panel sm:p-6">
            <p className="font-semibold text-map-text">
              {t('settings:offlineMapOnly')}
            </p>
            <p className="mt-1">{t('settings:offlineInfo')}</p>
          </section>
        </div>
      </div>

      {pickerOpen ? (
        <CustomRegionPicker
          remainingBytes={remainingBytes}
          onClose={() => setPickerOpen(false)}
          onCreate={handleCreate}
        />
      ) : null}

      {confirm ? (
        <ConfirmDialog
          title={
            confirm.kind === 'custom'
              ? t('settings:offlineDeleteCustomTitle')
              : t('settings:offlineDeleteConfirmTitle')
          }
          body={
            confirm.kind === 'custom'
              ? t('settings:offlineDeleteCustomBody')
              : t('settings:offlineDeleteConfirmBody')
          }
          confirmLabel={
            confirm.kind === 'custom'
              ? t('settings:offlineDeleteCustomConfirm')
              : t('settings:offlineDeleteConfirm')
          }
          cancelLabel={t('common:cancel')}
          busy={confirmBusy}
          onConfirm={() => void handleConfirm()}
          onClose={() => setConfirm(null)}
        />
      ) : null}
    </main>
  )
}
