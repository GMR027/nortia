import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Images, WifiOff } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { FormAlert } from '../auth/FormAlert'
import { formatBytes, formatPercent } from '../offline/format'
import {
  buildStorageUsage,
  fetchStorageQuotas,
  fetchStorageUsage,
} from './storage'
import { SettingsHeader, SettingsSection } from './SettingsUI'

export const STORAGE_USAGE_QUERY_KEY = 'settings-storage-usage'
export const STORAGE_QUOTAS_QUERY_KEY = 'settings-storage-quotas'

export function StorageSettingsPage() {
  const { t } = useTranslation('settings')
  const { user } = useAuth()

  const usageQuery = useQuery({
    queryKey: [STORAGE_USAGE_QUERY_KEY, user?.id],
    queryFn: () => fetchStorageUsage(user!.id),
    enabled: Boolean(user?.id),
    staleTime: 15_000,
  })

  const quotasQuery = useQuery({
    queryKey: [STORAGE_QUOTAS_QUERY_KEY],
    queryFn: fetchStorageQuotas,
    staleTime: 60_000,
  })

  const loading = usageQuery.isLoading || quotasQuery.isLoading
  const error = usageQuery.error || quotasQuery.error

  const usage =
    usageQuery.data && quotasQuery.data
      ? buildStorageUsage(
          usageQuery.data.photosBytes,
          usageQuery.data.offlineBytes,
          quotasQuery.data.freeBytes,
        )
      : null

  return (
    <main className="text-map-text">
      <div className="mx-auto w-full max-w-3xl">
        <SettingsHeader
          title={t('storageTitle')}
          subtitle={t('storageSubtitle')}
        />

        <div className="mt-6 grid gap-5">
          {error ? <FormAlert message={t('storageLoadError')} /> : null}

          <SettingsSection
            title={t('storageUsageTitle')}
            description={t('storageUsageBody')}
          >
            {loading || !usage ? (
              <p role="status" className="text-base text-map-muted">
                {t('storageLoading')}
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-title font-semibold leading-tight">
                    {t('storageUsed', {
                      used: formatBytes(usage.totalBytes),
                      total: formatBytes(usage.quotaBytes),
                    })}
                  </p>
                  <span className="text-base font-semibold text-map-muted">
                    {formatPercent(usage.percent)}
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(usage.percent)}
                  aria-label={t('storageUsageTitle')}
                  className="mt-3 h-2.5 overflow-hidden rounded-full bg-map-primary"
                >
                  <div
                    className="h-full rounded-full bg-mercedes-accent transition-[width] duration-300"
                    style={{ width: `${usage.percent}%` }}
                  />
                </div>

                <div className="mt-2 flex flex-wrap justify-between gap-2 text-base text-map-muted">
                  <span>
                    {t('storageFreePlan', {
                      size: formatBytes(usage.quotaBytes),
                    })}
                  </span>
                  <span>
                    {t('storageRemaining', {
                      remaining: formatBytes(usage.remainingBytes),
                    })}
                  </span>
                </div>

                <p className="mt-2 text-sm leading-snug text-map-muted">
                  {quotasQuery.data
                    ? t('storagePremiumNote', {
                        size: formatBytes(quotasQuery.data.premiumBytes),
                      })
                    : null}
                </p>
              </>
            )}
          </SettingsSection>

          {usage && usageQuery.data ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel">
                <Images
                  aria-hidden="true"
                  size={22}
                  className="text-mercedes-accent"
                />
                <h2 className="mt-3 text-body font-semibold">
                  {t('storagePhotosTitle')}
                </h2>
                <p className="mt-1 text-title font-semibold">
                  {formatBytes(usage.photosBytes)}
                </p>
                <p className="mt-1 text-base text-map-muted">
                  {t('storagePhotosCount', {
                    count: usageQuery.data.photosCount,
                  })}
                </p>
                <Link
                  to="/places"
                  className="mt-4 inline-flex min-h-11 items-center text-base font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 hover:decoration-mercedes-accent"
                >
                  {t('storageManagePhotos')}
                </Link>
              </section>

              <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel">
                <WifiOff
                  aria-hidden="true"
                  size={22}
                  className="text-mercedes-accent"
                />
                <h2 className="mt-3 text-body font-semibold">
                  {t('storageOfflineTitle')}
                </h2>
                <p className="mt-1 text-title font-semibold">
                  {formatBytes(usage.offlineBytes)}
                </p>
                <p className="mt-1 text-base text-map-muted">
                  {t('storageOfflineCount', {
                    count: usageQuery.data.offlineCount,
                  })}
                </p>
                <Link
                  to="/settings/offline"
                  className="mt-4 inline-flex min-h-11 items-center text-base font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 hover:decoration-mercedes-accent"
                >
                  {t('storageManageOffline')}
                </Link>
              </section>
            </div>
          ) : null}

          <p className="text-base leading-relaxed text-map-muted">
            {t('storageNote')}
          </p>
        </div>
      </div>
    </main>
  )
}
