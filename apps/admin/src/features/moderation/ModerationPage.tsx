import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import {
  Check,
  Eye,
  Flag,
  ImageOff,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import { ConfirmDialog } from '../../components/ui/confirm-dialog'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '../../components/ui/tabs'
import { formatDateTime } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import type {
  AdminPhotoRow,
  PhotoReportRow,
  PhotoStatus,
} from '../../lib/types'

type PhotoAction = {
  photo: AdminPhotoRow
  status: 'approved' | 'rejected' | 'hidden'
}

type ReportAction = {
  report: PhotoReportRow
  resolution: 'resolved' | 'dismissed'
}

const PHOTO_SELECT =
  'id,user_id,place_id,bucket_name,object_path,status,visibility,mime_type,size_bytes,created_at,deleted_at,place:saved_places(name),reports:photo_reports(id,status,resolved_at)'

const REPORT_SELECT =
  'id,photo_id,reporter_id,reason,details,status,created_at,resolved_at,photo:photos(id,status,bucket_name,object_path,place:saved_places(name))'

function statusTone(status: PhotoStatus) {
  if (status === 'approved') return 'success' as const
  if (status === 'flagged') return 'danger' as const
  if (status === 'rejected' || status === 'hidden') return 'warning' as const
  return 'neutral' as const
}

export function ModerationPage() {
  const { t } = useTranslation(['admin', 'common'])
  const { locale } = useLocale()
  const [photos, setPhotos] = useState<AdminPhotoRow[]>([])
  const [reports, setReports] = useState<PhotoReportRow[]>([])
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({})
  const [photoFilter, setPhotoFilter] = useState<'pending' | 'flagged'>('pending')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState(false)
  const [photoAction, setPhotoAction] = useState<PhotoAction | null>(null)
  const [reportAction, setReportAction] = useState<ReportAction | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)
    setSignedUrls({})

    const [photosResult, reportsResult] = await Promise.all([
      supabase
        .from('photos')
        .select(PHOTO_SELECT)
        .in('status', ['pending', 'flagged'])
        .is('deleted_at', null)
        .order('created_at', { ascending: false }),
      supabase
        .from('photo_reports')
        .select(REPORT_SELECT)
        .in('status', ['open', 'reviewing'])
        .order('created_at', { ascending: false }),
    ])

    if (photosResult.error || reportsResult.error) {
      setError(true)
      setPhotos([])
      setReports([])
      setLoading(false)
      return
    }

    const nextPhotos = (photosResult.data ?? []) as unknown as AdminPhotoRow[]
    const nextReports = (reportsResult.data ?? []) as unknown as PhotoReportRow[]
    setPhotos(nextPhotos)
    setReports(nextReports)

    const paths = new Map<string, string[]>()
    for (const photo of nextPhotos) {
      const list = paths.get(photo.bucket_name) ?? []
      list.push(photo.object_path)
      paths.set(photo.bucket_name, list)
    }
    for (const report of nextReports) {
      if (!report.photo) continue
      const list = paths.get(report.photo.bucket_name) ?? []
      list.push(report.photo.object_path)
      paths.set(report.photo.bucket_name, list)
    }

    const nextUrls: Record<string, string> = {}
    await Promise.all(
      [...paths.entries()].map(async ([bucket, bucketPaths]) => {
        const { data } = await supabase.storage
          .from(bucket)
          .createSignedUrls(bucketPaths, 60 * 60)
        for (const item of data ?? []) {
          if (item.path && item.signedUrl) {
            nextUrls[`${bucket}/${item.path}`] = item.signedUrl
          }
        }
      }),
    )
    setSignedUrls(nextUrls)
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filteredPhotos = useMemo(
    () => photos.filter((photo) => photo.status === photoFilter),
    [photoFilter, photos],
  )

  const showNotice = (key: string) => {
    setNotice(t(`moderation.${key}`))
    setActionError(false)
  }

  const runPhotoAction = async () => {
    if (!photoAction) return
    setBusy(true)
    setActionError(false)
    const { error: rpcError } = await supabase.rpc('admin_moderate_photo', {
      p_photo_id: photoAction.photo.id,
      p_status: photoAction.status,
      p_note: null,
    })
    setBusy(false)
    setPhotoAction(null)
    if (rpcError) {
      setActionError(true)
      return
    }
    showNotice(
      photoAction.status === 'approved'
        ? 'approved'
        : photoAction.status === 'rejected'
          ? 'rejected'
          : 'hidden',
    )
    await load()
  }

  const runReportAction = async () => {
    if (!reportAction) return
    setBusy(true)
    setActionError(false)
    const { error: rpcError } = await supabase.rpc('admin_resolve_report', {
      p_report_id: reportAction.report.id,
      p_resolution: reportAction.resolution,
    })
    setBusy(false)
    setReportAction(null)
    if (rpcError) {
      setActionError(true)
      return
    }
    showNotice(
      reportAction.resolution === 'resolved' ? 'reportResolved' : 'reportDismissed',
    )
    await load()
  }

  const openReports = (photoId: string) =>
    reports.filter((report) => report.photo_id === photoId).length

  return (
    <div className="mx-auto w-full max-w-7xl">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            {t('eyebrow')}
          </p>
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('moderation.title')}
          </h1>
          <p className="mt-2 text-base text-map-muted">
            {t('moderation.subtitle')}
          </p>
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw aria-hidden="true" size={16} className={loading ? 'animate-spin' : ''} />
          {t('moderation.refresh')}
        </Button>
      </header>

      {notice ? (
        <p role="status" className="mt-4 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm text-success">
          {notice}
        </p>
      ) : null}

      {actionError ? (
        <p role="alert" className="mt-4 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {t('moderation.actionError')}
        </p>
      ) : null}

      <Tabs defaultValue="photos" className="mt-6">
        <TabsList>
          <TabsTrigger value="photos">
            <ShieldCheck aria-hidden="true" size={16} />
            {t('moderation.tabs.photos')}
            <span className="rounded-full bg-map-primary px-2 text-xs">{photos.length}</span>
          </TabsTrigger>
          <TabsTrigger value="reports">
            <Flag aria-hidden="true" size={16} />
            {t('moderation.tabs.reports')}
            <span className="rounded-full bg-map-primary px-2 text-xs">{reports.length}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="photos">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1 rounded-xl border border-map-border bg-map-surface/70 p-1">
              {(['pending', 'flagged'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setPhotoFilter(status)}
                  className={`min-h-9 rounded-lg px-3 text-sm font-semibold transition-colors ${
                    photoFilter === status
                      ? 'bg-mercedes-accent text-accent-contrast'
                      : 'text-map-muted hover:bg-map-elevated hover:text-map-text'
                  }`}
                >
                  {t(`moderation.filters.${status}`)}
                </button>
              ))}
            </div>
            <p className="text-sm text-map-muted">{t('moderation.photoHint')}</p>
          </div>

          {loading ? (
            <p className="mt-6 flex items-center gap-2 text-sm text-map-muted">
              <LoaderCircle aria-hidden="true" size={17} className="animate-spin" />
              {t('moderation.loading')}
            </p>
          ) : error ? (
            <div role="alert" className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
              {t('moderation.error')}
              <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>
                {t('common:retry')}
              </Button>
            </div>
          ) : filteredPhotos.length === 0 ? (
            <Card className="mt-6">
              <CardContent className="grid min-h-48 place-items-center text-center text-sm text-map-muted">
                {t(`moderation.emptyPhotos.${photoFilter}`)}
              </CardContent>
            </Card>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredPhotos.map((photo) => {
                const url = signedUrls[`${photo.bucket_name}/${photo.object_path}`]
                return (
                  <Card key={photo.id} data-testid={`moderation-photo-${photo.id}`}>
                    <div className="aspect-[4/3] overflow-hidden rounded-t-2xl bg-map-primary">
                      {url ? (
                        <img
                          src={url}
                          alt=""
                          loading="lazy"
                          className="size-full object-cover"
                        />
                      ) : (
                        <div className="grid size-full place-items-center text-map-muted">
                          <ImageOff aria-hidden="true" size={28} />
                        </div>
                      )}
                    </div>
                    <CardContent className="grid gap-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold">
                            {photo.place?.name ?? t('moderation.noPlace')}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-map-muted">
                            {photo.user_id.slice(0, 8)} · {formatDateTime(photo.created_at, locale)}
                          </p>
                        </div>
                        <Badge tone={statusTone(photo.status)}>
                          {t(`moderation.status.${photo.status}`)}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-map-muted">
                        <span>{t('moderation.visibility')}: {photo.visibility === 'public' ? t('moderation.public') : t('moderation.private')}</span>
                        <span>·</span>
                        <span>{t('moderation.openReports', { count: openReports(photo.id) })}</span>
                      </div>
                      <div className="flex flex-wrap gap-2 border-t border-map-border pt-3">
                        <Button type="button" size="sm" onClick={() => setPhotoAction({ photo, status: 'approved' })}>
                          <Check aria-hidden="true" size={16} />
                          {t('moderation.approve')}
                        </Button>
                        <Button type="button" size="sm" variant="danger" onClick={() => setPhotoAction({ photo, status: 'rejected' })}>
                          <X aria-hidden="true" size={16} />
                          {t('moderation.reject')}
                        </Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setPhotoAction({ photo, status: 'hidden' })}>
                          <Eye aria-hidden="true" size={16} />
                          {t('moderation.hide')}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="reports">
          {loading ? (
            <p className="mt-6 flex items-center gap-2 text-sm text-map-muted">
              <LoaderCircle aria-hidden="true" size={17} className="animate-spin" />
              {t('moderation.loading')}
            </p>
          ) : error ? (
            <div role="alert" className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
              {t('moderation.error')}
              <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>
                {t('common:retry')}
              </Button>
            </div>
          ) : reports.length === 0 ? (
            <Card className="mt-6">
              <CardContent className="grid min-h-48 place-items-center text-center text-sm text-map-muted">
                {t('moderation.emptyReports')}
              </CardContent>
            </Card>
          ) : (
            <div className="mt-6 grid gap-4">
              {reports.map((report) => {
                const url = report.photo
                  ? signedUrls[`${report.photo.bucket_name}/${report.photo.object_path}`]
                  : null
                return (
                  <Card key={report.id} data-testid={`moderation-report-${report.id}`}>
                    <CardContent className="grid gap-4 sm:grid-cols-[10rem_1fr]">
                      <div className="aspect-[4/3] overflow-hidden rounded-xl bg-map-primary">
                        {url ? (
                          <img src={url} alt="" loading="lazy" className="size-full object-cover" />
                        ) : (
                          <div className="grid size-full place-items-center text-map-muted">
                            <ImageOff aria-hidden="true" size={24} />
                          </div>
                        )}
                      </div>
                      <div className="grid gap-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold">
                              {report.photo?.place?.name ?? t('moderation.noPlace')}
                            </p>
                            <p className="mt-0.5 text-xs text-map-muted">
                              {t(`moderation.reasons.${report.reason}`, { defaultValue: report.reason })}
                              {' · '}
                              {formatDateTime(report.created_at, locale)}
                            </p>
                          </div>
                          <Badge tone="danger">{t(`moderation.reportStatus.${report.status}`)}</Badge>
                        </div>
                        {report.details ? (
                          <p className="rounded-lg bg-map-primary px-3 py-2 text-sm text-map-muted">
                            {report.details}
                          </p>
                        ) : null}
                        <p className="font-mono text-xs text-map-muted">
                          {t('moderation.reporter')}: {report.reporter_id.slice(0, 8)}
                          {report.photo ? ` · ${t('moderation.photoStatus')}: ${t(`moderation.status.${report.photo.status}`)}` : ''}
                        </p>
                        <div className="flex flex-wrap gap-2 border-t border-map-border pt-3">
                          <Button type="button" size="sm" variant="danger" onClick={() => setReportAction({ report, resolution: 'resolved' })}>
                            <X aria-hidden="true" size={16} />
                            {t('moderation.confirmReport')}
                          </Button>
                          <Button type="button" size="sm" variant="secondary" onClick={() => setReportAction({ report, resolution: 'dismissed' })}>
                            <ShieldCheck aria-hidden="true" size={16} />
                            {t('moderation.dismissReport')}
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={Boolean(photoAction)}
        title={t('moderation.photoActionTitle')}
        description={
          photoAction
            ? t(`moderation.photoActionBody.${photoAction.status}`, {
                place: photoAction.photo.place?.name ?? '',
              })
            : ''
        }
        confirmLabel={t('moderation.confirmAction')}
        cancelLabel={t('common:cancel')}
        busy={busy}
        danger={photoAction?.status !== 'approved'}
        onCancel={() => setPhotoAction(null)}
        onConfirm={() => void runPhotoAction()}
      />

      <ConfirmDialog
        open={Boolean(reportAction)}
        title={t('moderation.reportActionTitle')}
        description={
          reportAction
            ? t(`moderation.reportActionBody.${reportAction.resolution}`)
            : ''
        }
        confirmLabel={t('moderation.confirmAction')}
        cancelLabel={t('common:cancel')}
        busy={busy}
        danger={reportAction?.resolution === 'resolved'}
        onCancel={() => setReportAction(null)}
        onConfirm={() => void runReportAction()}
      />
    </div>
  )
}
