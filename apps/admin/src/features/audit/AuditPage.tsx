import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { LoaderCircle, RefreshCw } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table'
import { supabase } from '../../lib/supabase'
import type { AuditRow } from '../../lib/types'

const PAGE_SIZE = 50
const ACTIONS = [
  'user_premium_toggled',
  'user_role_changed',
  'user_deleted',
  'user_banned',
  'user_unbanned',
  'account_deleted',
  'legal_document_created',
  'legal_document_updated',
  'legal_document_deleted',
  'notice_created',
  'notice_updated',
  'notice_deleted',
  'app_version_saved',
  'app_version_published',
  'app_version_deleted',
  'offline_region_created',
  'offline_region_updated',
  'offline_region_deleted',
  'poi_category_created',
  'poi_category_updated',
  'poi_category_deleted',
  'photo_approved',
  'photo_rejected',
  'photo_hidden',
  'photo_report_resolved',
  'photo_report_dismissed',
  'ticket_replied',
  'ticket_assigned',
  'ticket_status_changed',
] as const
const ENTITIES = [
  'user',
  'legal_document',
  'notice',
  'app_version',
  'offline_region',
  'poi_category',
  'photo',
  'photo_report',
  'support_ticket',
] as const

function formatDate(value: string, locale: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(locale === 'en' ? 'en' : 'es', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function AuditPage() {
  const { t } = useTranslation(['admin', 'common'])
  const { locale } = useLocale()
  const [action, setAction] = useState('all')
  const [entity, setEntity] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(0)
  const [rows, setRows] = useState<AuditRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)

    let query = supabase
      .from('admin_audit_log')
      .select(
        'id,admin_email,action,entity_type,entity_id,details,created_at',
      )
      .order('created_at', { ascending: false })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)

    if (action !== 'all') query = query.eq('action', action)
    if (entity !== 'all') query = query.eq('entity_type', entity)
    if (from) {
      query = query.gte('created_at', new Date(`${from}T00:00:00`).toISOString())
    }
    if (to) {
      query = query.lte(
        'created_at',
        new Date(`${to}T23:59:59.999`).toISOString(),
      )
    }

    const { data, error: queryError } = await query
    if (queryError) {
      setError(true)
      setRows([])
    } else {
      setRows((data ?? []) as AuditRow[])
    }
    setLoading(false)
  }, [action, entity, from, page, to])

  useEffect(() => {
    void load()
  }, [load])

  const changeAction = (value: string) => {
    setAction(value)
    setPage(0)
  }

  const changeEntity = (value: string) => {
    setEntity(value)
    setPage(0)
  }

  const changeFrom = (value: string) => {
    setFrom(value)
    setPage(0)
  }

  const changeTo = (value: string) => {
    setTo(value)
    setPage(0)
  }

  const clearFilters = () => {
    setAction('all')
    setEntity('all')
    setFrom('')
    setTo('')
    setPage(0)
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            {t('admin:eyebrow')}
          </p>
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('admin:audit.title')}
          </h1>
          <p className="mt-2 text-base text-map-muted">
            {t('admin:audit.subtitle')}
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw
            aria-hidden="true"
            size={16}
            className={loading ? 'animate-spin' : ''}
          />
          {t('admin:audit.refresh')}
        </Button>
      </header>

      {error ? (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          <span>{t('admin:audit.error')}</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void load()}
          >
            {t('admin:audit.retry')}
          </Button>
        </div>
      ) : null}

      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="grid gap-1.5">
          <span className="text-sm font-semibold">
            {t('admin:audit.filterAction')}
          </span>
          <select
            value={action}
            onChange={(event) => changeAction(event.target.value)}
            className="min-h-11 rounded-lg border border-map-border bg-map-primary px-3 text-sm text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <option value="all">{t('admin:audit.all')}</option>
            {ACTIONS.map((value) => (
              <option key={value} value={value}>
                {t(`admin:audit.actions.${value}`, { defaultValue: value })}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1.5">
          <span className="text-sm font-semibold">
            {t('admin:audit.filterEntity')}
          </span>
          <select
            value={entity}
            onChange={(event) => changeEntity(event.target.value)}
            className="min-h-11 rounded-lg border border-map-border bg-map-primary px-3 text-sm text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <option value="all">{t('admin:audit.all')}</option>
            {ENTITIES.map((value) => (
              <option key={value} value={value}>
                {t(`admin:audit.entities.${value}`, {
                  defaultValue: value,
                })}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1.5">
          <span className="text-sm font-semibold">
            {t('admin:audit.filterFrom')}
          </span>
          <input
            type="date"
            value={from}
            onChange={(event) => changeFrom(event.target.value)}
            className="min-h-11 rounded-lg border border-map-border bg-map-primary px-3 text-sm text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
        </label>

        <label className="grid gap-1.5">
          <span className="text-sm font-semibold">
            {t('admin:audit.filterTo')}
          </span>
          <input
            type="date"
            value={to}
            onChange={(event) => changeTo(event.target.value)}
            className="min-h-11 rounded-lg border border-map-border bg-map-primary px-3 text-sm text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
        </label>
      </div>

      <div className="mt-3 flex justify-end">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={clearFilters}
          disabled={
            action === 'all' &&
            entity === 'all' &&
            !from &&
            !to
          }
        >
          {t('admin:audit.clearFilters')}
        </Button>
      </div>

      <Card className="mt-5">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('admin:audit.date')}</TableHead>
                <TableHead>{t('admin:audit.action')}</TableHead>
                <TableHead>{t('admin:audit.entity')}</TableHead>
                <TableHead>{t('admin:audit.admin')}</TableHead>
                <TableHead>{t('admin:audit.details')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center">
                    <span className="inline-flex items-center gap-2 text-map-muted">
                      <LoaderCircle
                        aria-hidden="true"
                        size={17}
                        className="animate-spin"
                      />
                      {t('admin:audit.loading')}
                    </span>
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-map-muted">
                    {t('admin:audit.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(row.created_at, locale)}
                    </TableCell>
                    <TableCell>
                      <span className="font-semibold">
                        {t(`admin:audit.actions.${row.action}`, {
                          defaultValue: row.action,
                        })}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="font-semibold">
                        {t(`admin:audit.entities.${row.entity_type}`, {
                          defaultValue: row.entity_type,
                        })}
                      </span>
                      {row.entity_id ? (
                        <span className="mt-0.5 block max-w-44 truncate text-xs text-map-muted">
                          {row.entity_id}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>{row.admin_email ?? '—'}</TableCell>
                    <TableCell>
                      <code className="block max-w-72 overflow-hidden text-ellipsis whitespace-nowrap rounded bg-map-primary px-2 py-1 text-xs text-map-muted">
                        {JSON.stringify(row.details)}
                      </code>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-map-muted">
          {t('admin:audit.page', { page: page + 1 })}
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={page === 0 || loading}
            onClick={() => setPage((current) => Math.max(0, current - 1))}
          >
            {t('admin:audit.previous')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={rows.length < PAGE_SIZE || loading}
            onClick={() => setPage((current) => current + 1)}
          >
            {t('admin:audit.next')}
          </Button>
        </div>
      </div>
    </div>
  )
}
