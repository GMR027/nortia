import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import { ConfirmDialog } from '../../components/ui/confirm-dialog'
import {
  Dialog,
  DialogContent,
  DialogFooter,
} from '../../components/ui/dialog'
import { Input } from '../../components/ui/input'
import { Textarea } from '../../components/ui/textarea'
import { formatDateTime, fromDateTimeLocal, toDateTimeLocal } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import type { NoticeRow, NoticeSeverity } from '../../lib/types'

const SEVERITIES: NoticeSeverity[] = ['info', 'warning', 'critical']

type NoticeForm = {
  id: string | null
  titleEs: string
  titleEn: string
  bodyEs: string
  bodyEn: string
  severity: NoticeSeverity
  linkUrl: string
  startsAt: string
  endsAt: string
  isActive: boolean
}

function emptyForm(): NoticeForm {
  return {
    id: null,
    titleEs: '',
    titleEn: '',
    bodyEs: '',
    bodyEn: '',
    severity: 'info',
    linkUrl: '',
    startsAt: toDateTimeLocal(new Date().toISOString()),
    endsAt: '',
    isActive: true,
  }
}

function formFromRow(row: NoticeRow): NoticeForm {
  return {
    id: row.id,
    titleEs: row.title_es,
    titleEn: row.title_en,
    bodyEs: row.body_es,
    bodyEn: row.body_en,
    severity: row.severity,
    linkUrl: row.link_url ?? '',
    startsAt: toDateTimeLocal(row.starts_at),
    endsAt: toDateTimeLocal(row.ends_at),
    isActive: row.is_active,
  }
}

export function NoticesTab() {
  const { t } = useTranslation(['admin', 'common'])
  const { locale } = useLocale()
  const [rows, setRows] = useState<NoticeRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [form, setForm] = useState<NoticeForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<NoticeRow | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)
    const { data, error: queryError } = await supabase
      .from('notices')
      .select('*')
      .order('starts_at', { ascending: false })
    if (queryError) {
      setError(true)
      setRows([])
    } else {
      setRows((data ?? []) as NoticeRow[])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    if (!form) return
    setSaving(true)
    setActionError(false)

    const payload = {
      title_es: form.titleEs.trim(),
      title_en: form.titleEn.trim(),
      body_es: form.bodyEs.trim(),
      body_en: form.bodyEn.trim(),
      severity: form.severity,
      link_url: form.linkUrl.trim() || null,
      starts_at: fromDateTimeLocal(form.startsAt) ?? new Date().toISOString(),
      ends_at: fromDateTimeLocal(form.endsAt),
      is_active: form.isActive,
    }

    const { error: saveError } = form.id
      ? await supabase.from('notices').update(payload).eq('id', form.id)
      : await supabase.from('notices').insert(payload)

    setSaving(false)
    if (saveError) {
      setActionError(true)
      return
    }
    setForm(null)
    await load()
  }

  const remove = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setActionError(false)
    const { error: deleteError } = await supabase
      .from('notices')
      .delete()
      .eq('id', deleteTarget.id)
    setDeleting(false)
    setDeleteTarget(null)
    if (deleteError) {
      setActionError(true)
      return
    }
    await load()
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-map-muted">{t('content.notices.help')}</p>
        <Button type="button" onClick={() => setForm(emptyForm())}>
          <Plus aria-hidden="true" size={17} />
          {t('content.notices.new')}
        </Button>
      </div>

      {actionError ? (
        <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {t('content.actionError')}
        </p>
      ) : null}

      <Card>
        <CardContent className="p-0">
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[50rem] border-collapse text-left">
              <thead className="border-b border-map-border text-xs uppercase tracking-wide text-map-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">{t('content.notices.title')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.notices.severity')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.notices.startsAt')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.notices.endsAt')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.status')}</th>
                  <th className="px-4 py-3 text-right font-semibold">{t('content.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-map-border/70">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-map-muted">
                      {t('common:loading')}
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center">
                      <div className="grid justify-items-center gap-3 text-sm text-danger">
                        {t('content.error')}
                        <Button type="button" size="sm" variant="secondary" onClick={() => void load()}>
                          {t('common:retry')}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-map-muted">
                      {t('content.empty')}
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.id} className="transition-colors hover:bg-map-primary/40">
                      <td className="px-4 py-3 text-sm font-semibold">
                        {locale === 'en' ? row.title_en : row.title_es}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={row.severity === 'critical' ? 'danger' : row.severity === 'warning' ? 'warning' : 'neutral'}>
                          {t(`content.notices.severities.${row.severity}`)}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-sm text-map-muted">
                        {formatDateTime(row.starts_at, locale)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-sm text-map-muted">
                        {row.ends_at ? formatDateTime(row.ends_at, locale) : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={row.is_active ? 'success' : 'neutral'}>
                          {row.is_active ? t('content.active') : t('content.inactive')}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button type="button" size="sm" variant="ghost" onClick={() => setForm(formFromRow(row))}>
                            <Pencil aria-hidden="true" size={16} />
                            {t('content.edit')}
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="text-danger hover:bg-danger/10 hover:text-danger"
                            aria-label={t('content.delete')}
                            onClick={() => setDeleteTarget(row)}
                          >
                            <Trash2 aria-hidden="true" size={16} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={Boolean(form)} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent className="max-w-4xl" title={form?.id ? t('content.notices.editTitle') : t('content.notices.newTitle')} description={t('content.notices.formHelp')}>
          {form ? (
            <div className="grid gap-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.notices.titleEs')}</span>
                  <Input value={form.titleEs} onChange={(event) => setForm({ ...form, titleEs: event.target.value })} required />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.notices.titleEn')}</span>
                  <Input value={form.titleEn} onChange={(event) => setForm({ ...form, titleEn: event.target.value })} required />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.notices.bodyEs')}</span>
                  <Textarea value={form.bodyEs} onChange={(event) => setForm({ ...form, bodyEs: event.target.value })} required />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.notices.bodyEn')}</span>
                  <Textarea value={form.bodyEn} onChange={(event) => setForm({ ...form, bodyEn: event.target.value })} required />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.notices.severity')}</span>
                  <select
                    value={form.severity}
                    onChange={(event) => setForm({ ...form, severity: event.target.value as NoticeSeverity })}
                    className="min-h-11 rounded-lg border border-map-border bg-map-primary px-3 text-sm text-map-text"
                  >
                    {SEVERITIES.map((severity) => (
                      <option key={severity} value={severity}>
                        {t(`content.notices.severities.${severity}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.notices.linkUrl')}</span>
                  <Input value={form.linkUrl} onChange={(event) => setForm({ ...form, linkUrl: event.target.value })} placeholder="/announcements" />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.notices.startsAt')}</span>
                  <Input type="datetime-local" value={form.startsAt} onChange={(event) => setForm({ ...form, startsAt: event.target.value })} required />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.notices.endsAt')}</span>
                  <Input type="datetime-local" value={form.endsAt} onChange={(event) => setForm({ ...form, endsAt: event.target.value })} />
                </label>
              </div>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} />
                {t('content.notices.activeHelp')}
              </label>
              {actionError ? (
                <p
                  role="alert"
                  className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
                >
                  {t('content.actionError')}
                </p>
              ) : null}

              <DialogFooter>
                <Button type="button" variant="secondary" onClick={() => setForm(null)} disabled={saving}>
                  {t('common:cancel')}
                </Button>
                <Button type="button" onClick={() => void save()} disabled={saving}>
                  {saving ? t('content.saving') : t('common:save')}
                </Button>
              </DialogFooter>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t('content.deleteTitle')}
        description={t('content.notices.deleteBody')}
        confirmLabel={t('content.delete')}
        cancelLabel={t('common:cancel')}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void remove()}
      />
    </div>
  )
}
