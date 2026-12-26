import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { LoaderCircle, RefreshCw } from 'lucide-react'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import { Switch } from '../../components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table'
import { formatDateTime } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import type { ClientErrorRow } from '../../lib/types'

const PAGE_SIZE = 50
const APPS = ['web', 'admin', 'android'] as const
const FIELD_CLASS =
  'min-h-11 rounded-lg border border-map-border bg-map-primary px-3 text-sm text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'

export function ErrorsPage() {
  const { t } = useTranslation('admin')
  const { locale } = useLocale()
  const [app, setApp] = useState('all')
  const [version, setVersion] = useState('')
  const [showResolved, setShowResolved] = useState(false)
  const [page, setPage] = useState(0)
  const [rows, setRows] = useState<ClientErrorRow[]>([])
  const [loading, setLoading] = useState(true)
  const [problem, setProblem] = useState<'loadError' | 'saveError' | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setProblem(null)

    let query = supabase
      .from('client_errors')
      .select(
        'id,app,version,message,stack,screen,occurrences,first_seen_at,last_seen_at,resolved_at',
      )
      .order('last_seen_at', { ascending: false })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)

    if (app !== 'all') query = query.eq('app', app)
    if (version.trim()) query = query.like('version', `${version.trim()}%`)
    if (!showResolved) query = query.is('resolved_at', null)

    const { data, error } = await query
    if (error) {
      setProblem('loadError')
      setRows([])
    } else {
      setRows((data ?? []) as ClientErrorRow[])
    }
    setLoading(false)
  }, [app, page, showResolved, version])

  useEffect(() => {
    // Espera a que se termine de escribir la versión.
    const timer = window.setTimeout(() => void load(), 200)
    return () => window.clearTimeout(timer)
  }, [load])

  const toggleResolved = async (row: ClientErrorRow) => {
    setSavingId(row.id)
    const { error } = await supabase.rpc('resolve_client_error', {
      p_id: row.id,
      p_resolved: row.resolved_at === null,
    })
    setSavingId(null)
    if (error) setProblem('saveError')
    else await load()
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            {t('eyebrow')}
          </p>
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('errorLog.title')}
          </h1>
          <p className="mt-2 text-base text-map-muted">
            {t('errorLog.subtitle')}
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
          {t('errorLog.refresh')}
        </Button>
      </header>

      {problem ? (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          <span>{t(`errorLog.${problem}`)}</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void load()}
          >
            {t('errorLog.retry')}
          </Button>
        </div>
      ) : null}

      <div className="mt-5 grid items-end gap-3 sm:grid-cols-3">
        <label className="grid gap-1.5">
          <span className="text-sm font-semibold">
            {t('errorLog.filterApp')}
          </span>
          <select
            value={app}
            onChange={(event) => {
              setApp(event.target.value)
              setPage(0)
            }}
            className={FIELD_CLASS}
          >
            <option value="all">{t('errorLog.all')}</option>
            {APPS.map((value) => (
              <option key={value} value={value}>
                {t(`errorLog.apps.${value}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1.5">
          <span className="text-sm font-semibold">
            {t('errorLog.filterVersion')}
          </span>
          <input
            type="search"
            value={version}
            placeholder="0.7.0"
            onChange={(event) => {
              setVersion(event.target.value)
              setPage(0)
            }}
            className={FIELD_CLASS}
          />
        </label>

        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
          <Switch
            checked={showResolved}
            onCheckedChange={(checked) => {
              setShowResolved(checked)
              setPage(0)
            }}
          />
          {t('errorLog.showResolved')}
        </label>
      </div>

      <Card className="mt-5">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('errorLog.error')}</TableHead>
                <TableHead>{t('errorLog.app')}</TableHead>
                <TableHead>{t('errorLog.count')}</TableHead>
                <TableHead>{t('errorLog.lastSeen')}</TableHead>
                <TableHead>{t('errorLog.state')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-8 text-center text-map-muted"
                  >
                    {loading ? (
                      <span className="inline-flex items-center gap-2">
                        <LoaderCircle
                          aria-hidden="true"
                          size={17}
                          className="animate-spin"
                        />
                        {t('errorLog.loading')}
                      </span>
                    ) : (
                      t('errorLog.empty')
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="max-w-xl align-top">
                      <p className="break-words font-semibold">{row.message}</p>
                      <p className="mt-0.5 text-xs text-map-muted">
                        {row.screen
                          ? `${t('errorLog.screen', { screen: row.screen })} · `
                          : ''}
                        {t('errorLog.firstSeen', {
                          date: formatDateTime(row.first_seen_at, locale),
                        })}
                      </p>
                      <details className="mt-1.5 text-xs">
                        <summary className="cursor-pointer py-1 font-semibold text-mercedes-accent">
                          {t('errorLog.details')}
                        </summary>
                        <pre className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded bg-map-primary p-2 text-map-muted">
                          {row.stack || t('errorLog.noStack')}
                        </pre>
                      </details>
                    </TableCell>
                    <TableCell className="whitespace-nowrap align-top">
                      <span className="font-semibold">
                        {t(`errorLog.apps.${row.app}`)}
                      </span>
                      <span className="mt-0.5 block text-xs text-map-muted">
                        {row.version}
                      </span>
                    </TableCell>
                    <TableCell className="align-top tabular-nums">
                      {row.occurrences}
                    </TableCell>
                    <TableCell className="whitespace-nowrap align-top">
                      {formatDateTime(row.last_seen_at, locale)}
                    </TableCell>
                    <TableCell className="align-top">
                      <Badge tone={row.resolved_at ? 'success' : 'warning'}>
                        {t(row.resolved_at ? 'errorLog.resolved' : 'errorLog.open')}
                      </Badge>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={savingId === row.id}
                        onClick={() => void toggleResolved(row)}
                        className="mt-1.5 whitespace-nowrap"
                      >
                        {t(row.resolved_at ? 'errorLog.reopen' : 'errorLog.resolve')}
                      </Button>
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
          {t('errorLog.page', { page: page + 1 })}
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={page === 0 || loading}
            onClick={() => setPage((current) => Math.max(0, current - 1))}
          >
            {t('errorLog.previous')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={rows.length < PAGE_SIZE || loading}
            onClick={() => setPage((current) => current + 1)}
          >
            {t('errorLog.next')}
          </Button>
        </div>
      </div>
    </div>
  )
}
