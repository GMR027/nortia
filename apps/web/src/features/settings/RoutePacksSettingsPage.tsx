import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Check,
  Download,
  LoaderCircle,
  RefreshCw,
  Trash2,
  WifiOff,
} from 'lucide-react'
import { useLocale } from '@nortia/shared/i18n'
import { BrandLogo } from '../../components/BrandLogo'
import { FormAlert } from '../auth/FormAlert'
import { useOnlineStatus } from '../offline/useOnlineStatus'
import { formatBytes } from '../offline/format'
import {
  ROUTE_PACKS_CATALOG_CACHE_KEY,
  routePackDisplayName,
  type InstalledRoutePack,
  type RoutePackCatalogEntry,
} from '../routePacks/types'
import {
  readInstalledRoutePacks,
  parseCatalogJson,
} from '../routePacks/localIndex'
import {
  RoutePackDownloadError,
  deleteRoutePackArchive,
  downloadRoutePackArchive,
  formatRoutePackBytes,
  routePackStorageEstimate,
} from '../routePacks/storage'
import { closeLocalValhalla } from '../routePacks/localValhalla'

const primaryButtonClass =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

const secondaryButtonClass =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-4 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

type DownloadState = {
  packId: string
  status: 'downloading' | 'error'
  percent: number
  receivedBytes: number
  totalBytes: number
  error?: string
  errorCode?: string
}

function readCachedCatalog(): RoutePackCatalogEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) return []
  try {
    const raw = window.localStorage.getItem(ROUTE_PACKS_CATALOG_CACHE_KEY)
    if (!raw) return []
    return parseCatalogJson(raw).filter((entry) => Boolean(entry.web))
  } catch {
    return []
  }
}

function saveCachedCatalog(raw: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    window.localStorage.setItem(ROUTE_PACKS_CATALOG_CACHE_KEY, raw)
  } catch {
    // La caché del catálogo es opcional.
  }
}

function installedToEntry(pack: InstalledRoutePack): RoutePackCatalogEntry {
  return {
    id: pack.id,
    slug: pack.slug,
    nameEs: pack.nameEs,
    nameEn: pack.nameEn,
    country: pack.country,
    version: pack.version,
    bbox: pack.bbox,
    sizeBytes: pack.web.tilesSizeBytes,
    sha256: pack.web.tilesSha256,
    file: `${pack.id}-${pack.version}.tiles.tar`,
    url: pack.web.tilesUrl,
    modes: [],
    web: pack.web,
  }
}

export function RoutePacksSettingsPage() {
  const { t } = useTranslation(['settings', 'common'])
  const { locale } = useLocale()
  const online = useOnlineStatus()
  const [catalog, setCatalog] = useState<RoutePackCatalogEntry[]>(() =>
    readCachedCatalog(),
  )
  const [installed, setInstalled] = useState<InstalledRoutePack[]>(() =>
    readInstalledRoutePacks(),
  )
  const [loading, setLoading] = useState(false)
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [download, setDownload] = useState<DownloadState | null>(null)
  const [storage, setStorage] = useState<{
    usage: number
    quota: number
  } | null>(null)
  const activeControllerRef = useRef<AbortController | null>(null)

  const refreshStorage = useCallback(() => {
    void routePackStorageEstimate().then(setStorage)
  }, [])

  const loadCatalog = useCallback(async () => {
    setLoading(true)
    setCatalogError(null)
    try {
      const response = await fetch('/route-packs/catalog.json', {
        cache: 'no-store',
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const raw = await response.text()
      const entries = parseCatalogJson(raw).filter((entry) => Boolean(entry.web))
      saveCachedCatalog(raw)
      setCatalog(entries)
    } catch {
      const cached = readCachedCatalog()
      setCatalog(cached)
      if (cached.length === 0) {
        setCatalogError(t('settings:routePacksCatalogError'))
      }
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    void loadCatalog()
  }, [loadCatalog])

  useEffect(() => {
    refreshStorage()
    const onChange = () => setInstalled(readInstalledRoutePacks())
    window.addEventListener('nortia:route-packs-changed', onChange)
    return () => window.removeEventListener('nortia:route-packs-changed', onChange)
  }, [refreshStorage])

  useEffect(
    () => () => {
      activeControllerRef.current?.abort()
    },
    [],
  )

  const entries = useMemo(() => {
    const byId = new Map<string, RoutePackCatalogEntry>()
    for (const entry of catalog) {
      if (entry.web) byId.set(entry.id, entry)
    }
    for (const pack of installed) {
      if (!byId.has(pack.id)) byId.set(pack.id, installedToEntry(pack))
    }
    return [...byId.values()]
  }, [catalog, installed])

  const installedById = useMemo(
    () => new Map(installed.map((pack) => [pack.id, pack])),
    [installed],
  )

  const errorMessage = useCallback(
    (error: unknown): { message: string; code: string } => {
      if (error instanceof RoutePackDownloadError) {
        if (error.code === 'http') {
          return {
            code: error.code,
            message: t('settings:routePackErrorHttp', {
              status: error.status ?? 0,
            }),
          }
        }
        const key = `routePackError${error.code.charAt(0).toUpperCase()}${error.code.slice(1)}`
        return { code: error.code, message: t(`settings:${key}`) }
      }
      return {
        code: 'storage',
        message: t('settings:routePackErrorStorage'),
      }
    },
    [t],
  )

  const startDownload = useCallback(
    async (entry: RoutePackCatalogEntry) => {
      if (!entry.web) return
      if (!online) {
        setNotice(t('settings:routePacksNeedsConnection'))
        return
      }
      if (download?.status === 'downloading') return
      setNotice(null)
      const controller = new AbortController()
      activeControllerRef.current = controller
      setDownload({
        packId: entry.id,
        status: 'downloading',
        percent: 0,
        receivedBytes: 0,
        totalBytes: entry.web.tilesSizeBytes,
      })
      closeLocalValhalla()
      try {
        await downloadRoutePackArchive(entry, {
          signal: controller.signal,
          onProgress: (progress) => {
            setDownload({
              packId: entry.id,
              status: 'downloading',
              percent: progress.percent,
              receivedBytes: progress.receivedBytes,
              totalBytes: progress.totalBytes,
            })
          },
        })
        setInstalled(readInstalledRoutePacks())
        setDownload(null)
        setNotice(
          t('settings:routePacksInstalledNotice', {
            name: routePackDisplayName(entry, locale),
          }),
        )
        refreshStorage()
      } catch (error) {
        if (
          error instanceof RoutePackDownloadError &&
          error.code === 'aborted'
        ) {
          setDownload(null)
          return
        }
        const mapped = errorMessage(error)
        setDownload({
          packId: entry.id,
          status: 'error',
          percent: 0,
          receivedBytes: 0,
          totalBytes: entry.web.tilesSizeBytes,
          error: mapped.message,
          errorCode: mapped.code,
        })
      } finally {
        activeControllerRef.current = null
      }
    },
    [download?.status, errorMessage, locale, online, refreshStorage, t],
  )

  const cancelDownload = useCallback(() => {
    activeControllerRef.current?.abort()
    activeControllerRef.current = null
    setDownload(null)
  }, [])

  const removePack = useCallback(
    async (pack: InstalledRoutePack) => {
      setNotice(null)
      closeLocalValhalla()
      await deleteRoutePackArchive(pack)
      setInstalled(readInstalledRoutePacks())
      if (download?.packId === pack.id) setDownload(null)
      refreshStorage()
    },
    [download?.packId, refreshStorage],
  )

  const storageText =
    storage && storage.quota > 0
      ? t('settings:routePacksStorage', {
          used: formatRoutePackBytes(storage.usage),
          total: formatRoutePackBytes(storage.quota),
        })
      : null

  return (
    <main className="text-map-text">
      <div className="mx-auto w-full max-w-4xl">
        <header className="mt-4">
          <BrandLogo size={28} />
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('settings:routePacksTitle')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('settings:routePacksSubtitle')}
          </p>
        </header>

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
              <span>{t('settings:routePacksOfflineNotice')}</span>
            </p>
          ) : null}

          {catalogError ? <FormAlert message={catalogError} /> : null}

          {notice ? (
            <p
              role="status"
              className="rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-base leading-snug text-success"
            >
              {notice}
            </p>
          ) : null}

          <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-title font-semibold leading-tight">
                  {t('settings:routePacksAvailableTitle')}
                </h2>
                <p className="mt-1 text-base leading-relaxed text-map-muted">
                  {t('settings:routePacksBody')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadCatalog()}
                disabled={loading || !online}
                className={secondaryButtonClass}
              >
                {loading ? (
                  <LoaderCircle
                    aria-hidden="true"
                    size={18}
                    className="animate-spin"
                  />
                ) : (
                  <RefreshCw aria-hidden="true" size={18} />
                )}
                {t('settings:routePacksRefresh')}
              </button>
            </div>
            <div className="mt-4 grid gap-1 text-base text-map-muted">
              <span>
                {t('settings:routePacksInstalledCount', {
                  count: installed.length,
                })}
              </span>
              {storageText ? <span>{storageText}</span> : null}
              <span>{t('settings:routePacksInfo')}</span>
            </div>
          </section>

          {loading && entries.length === 0 ? (
            <p className="flex items-center gap-2 text-base text-map-muted">
              <LoaderCircle
                aria-hidden="true"
                size={18}
                className="animate-spin"
              />
              {t('settings:routePacksLoading')}
            </p>
          ) : null}

          {entries.length === 0 && !loading ? (
            <p className="rounded-xl border border-map-border bg-map-elevated px-4 py-3 text-base text-map-muted">
              {t('settings:routePacksEmpty')}
            </p>
          ) : null}

          {entries.map((entry) => {
            const packInstalled = installedById.get(entry.id)
            const installedCurrent =
              packInstalled !== undefined &&
              packInstalled.version === entry.version
            const updateAvailable =
              packInstalled !== undefined &&
              packInstalled.version !== entry.version
            const state = download?.packId === entry.id ? download : null
            const downloading = state?.status === 'downloading'
            const failed = state?.status === 'error'

            return (
              <section
                key={entry.id}
                className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-title font-semibold leading-tight">
                      {routePackDisplayName(entry, locale)}
                    </h2>
                    <p className="mt-1 text-base text-map-muted">
                      {t('settings:routePacksVersion', {
                        version: entry.version,
                        size: formatBytes(entry.web?.tilesSizeBytes ?? 0),
                      })}
                    </p>
                  </div>
                  {installedCurrent ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-success/40 bg-success/10 px-3 py-1 text-sm font-semibold text-success">
                      <Check aria-hidden="true" size={16} />
                      {t('settings:routePacksInstalledBadge')}
                    </span>
                  ) : updateAvailable ? (
                    <span className="rounded-full border border-warning/40 bg-warning/10 px-3 py-1 text-sm font-semibold text-warning">
                      {t('settings:routePacksUpdateAvailable')}
                    </span>
                  ) : null}
                </div>

                {downloading && state ? (
                  <div className="mt-4">
                    <div
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={state.percent}
                      className="h-2.5 overflow-hidden rounded-full bg-map-primary"
                    >
                      <div
                        className="h-full rounded-full bg-mercedes-accent transition-[width] duration-300"
                        style={{ width: `${state.percent}%` }}
                      />
                    </div>
                    <p className="mt-2 text-sm text-map-muted">
                      {t('settings:routePacksDownloading', {
                        percent: state.percent,
                        size: formatBytes(state.receivedBytes),
                      })}
                    </p>
                  </div>
                ) : null}

                {failed && state?.error ? (
                  <p
                    role="alert"
                    className="mt-3 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-base text-danger"
                  >
                    {state.error}
                  </p>
                ) : null}

                <div className="mt-4 flex flex-wrap gap-2">
                  {downloading ? (
                    <button
                      type="button"
                      onClick={cancelDownload}
                      className={secondaryButtonClass}
                    >
                      {t('settings:routePacksCancel')}
                    </button>
                  ) : installedCurrent && packInstalled ? (
                    <button
                      type="button"
                      onClick={() => void removePack(packInstalled)}
                      className={secondaryButtonClass}
                    >
                      <Trash2 aria-hidden="true" size={18} />
                      {t('settings:routePacksDelete')}
                    </button>
                  ) : failed ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void startDownload(entry)}
                        disabled={!online || download?.status === 'downloading'}
                        className={primaryButtonClass}
                      >
                        <Download aria-hidden="true" size={18} />
                        {t('settings:routePacksRetry')}
                      </button>
                      {packInstalled ? (
                        <button
                          type="button"
                          onClick={() => void removePack(packInstalled)}
                          className={secondaryButtonClass}
                        >
                          <Trash2 aria-hidden="true" size={18} />
                          {t('settings:routePacksDelete')}
                        </button>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => void startDownload(entry)}
                        disabled={
                          !online || download?.status === 'downloading'
                        }
                        className={primaryButtonClass}
                      >
                        <Download aria-hidden="true" size={18} />
                        {updateAvailable
                          ? t('settings:routePacksUpdate')
                          : t('settings:routePacksDownload', {
                              size: formatBytes(entry.web?.tilesSizeBytes ?? 0),
                            })}
                      </button>
                      {packInstalled ? (
                        <button
                          type="button"
                          onClick={() => void removePack(packInstalled)}
                          disabled={download?.status === 'downloading'}
                          className={secondaryButtonClass}
                        >
                          <Trash2 aria-hidden="true" size={18} />
                          {t('settings:routePacksDelete')}
                        </button>
                      ) : null}
                    </>
                  )}
                </div>
              </section>
            )
          })}
        </div>
      </div>
    </main>
  )
}
