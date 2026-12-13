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
import { formatDateTime, fromDateTimeLocal, toDateTimeLocal } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import type { LegalDocumentRow, LegalDocumentType } from '../../lib/types'
import { MarkdownEditor } from './MarkdownEditor'

const TYPES: LegalDocumentType[] = [
  'terms',
  'privacy',
  'cookies',
  'legal_notice',
]

type LegalForm = {
  id: string | null
  type: LegalDocumentType
  version: string
  titleEs: string
  titleEn: string
  contentEs: string
  contentEn: string
  effectiveAt: string
  isActive: boolean
  requiresReacceptance: boolean
}

function emptyForm(): LegalForm {
  return {
    id: null,
    type: 'terms',
    version: '',
    titleEs: '',
    titleEn: '',
    contentEs: '',
    contentEn: '',
    effectiveAt: toDateTimeLocal(new Date().toISOString()),
    isActive: true,
    requiresReacceptance: true,
  }
}

function formFromRow(row: LegalDocumentRow): LegalForm {
  return {
    id: row.id,
    type: row.type,
    version: row.version,
    titleEs: row.title_es,
    titleEn: row.title_en,
    contentEs: row.content_es,
    contentEn: row.content_en,
    effectiveAt: toDateTimeLocal(row.effective_at),
    isActive: row.is_active,
    requiresReacceptance: row.requires_reacceptance,
  }
}

export function LegalTab() {
  const { t } = useTranslation(['admin', 'common'])
  const { locale } = useLocale()
  const [rows, setRows] = useState<LegalDocumentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [form, setForm] = useState<LegalForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<LegalDocumentRow | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)
    const { data, error: queryError } = await supabase
      .from('legal_documents')
      .select('*')
      .order('type')
      .order('effective_at', { ascending: false })
    if (queryError) {
      setError(true)
      setRows([])
    } else {
      setRows((data ?? []) as LegalDocumentRow[])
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
      type: form.type,
      version: form.version.trim(),
      title_es: form.titleEs.trim(),
      title_en: form.titleEn.trim(),
      content_es: form.contentEs,
      content_en: form.contentEn,
      effective_at:
        fromDateTimeLocal(form.effectiveAt) ?? new Date().toISOString(),
      is_active: form.isActive,
      requires_reacceptance: form.requiresReacceptance,
    }

    const { error: saveError } = form.id
      ? await supabase.from('legal_documents').update(payload).eq('id', form.id)
      : await supabase.from('legal_documents').insert(payload)

    setSaving(false)
    if (saveError) {
      setActionError(true)
      return
    }
    setForm(null)
    await load()
  }

  const toggleActive = async (row: LegalDocumentRow) => {
    setActionError(false)
    const { error: toggleError } = await supabase
      .from('legal_documents')
      .update({ is_active: !row.is_active })
      .eq('id', row.id)
    if (toggleError) {
      setActionError(true)
    } else {
      await load()
    }
  }

  const remove = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setActionError(false)
    const { error: deleteError } = await supabase
      .from('legal_documents')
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
        <p className="text-sm text-map-muted">{t('content.legal.help')}</p>
        <Button type="button" onClick={() => setForm(emptyForm())}>
          <Plus aria-hidden="true" size={17} />
          {t('content.legal.new')}
        </Button>
      </div>

      {actionError ? (
        <p
          role="alert"
          className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {t('content.actionError')}
        </p>
      ) : null}

      <Card>
        <CardContent className="p-0">
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[52rem] border-collapse text-left">
              <thead className="border-b border-map-border text-xs uppercase tracking-wide text-map-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">{t('content.legal.type')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.legal.version')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.legal.title')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.status')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.legal.effectiveAt')}</th>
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
                        {t(`content.legal.types.${row.type}`)}
                      </td>
                      <td className="px-4 py-3 text-sm">v{row.version}</td>
                      <td className="px-4 py-3 text-sm">
                        {locale === 'en' ? row.title_en : row.title_es}
                        {row.requires_reacceptance ? (
                          <span className="mt-1 block text-xs text-warning">
                            {t('content.legal.requiresReacceptance')}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={row.is_active ? 'success' : 'neutral'}>
                          {row.is_active
                            ? t('content.active')
                            : t('content.inactive')}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-sm text-map-muted">
                        {formatDateTime(row.effective_at, locale)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setForm(formFromRow(row))}
                          >
                            <Pencil aria-hidden="true" size={16} />
                            {t('content.edit')}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void toggleActive(row)}
                          >
                            {row.is_active
                              ? t('content.deactivate')
                              : t('content.activate')}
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

      <Dialog
        open={Boolean(form)}
        onOpenChange={(open) => !open && setForm(null)}
      >
        <DialogContent
          className="max-w-5xl"
          title={form?.id ? t('content.legal.editTitle') : t('content.legal.newTitle')}
          description={t('content.legal.formHelp')}
        >
          {form ? (
            <div className="grid gap-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.legal.type')}</span>
                  <select
                    value={form.type}
                    onChange={(event) =>
                      setForm({ ...form, type: event.target.value as LegalDocumentType })
                    }
                    className="min-h-11 rounded-lg border border-map-border bg-map-primary px-3 text-sm text-map-text"
                  >
                    {TYPES.map((type) => (
                      <option key={type} value={type}>
                        {t(`content.legal.types.${type}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.legal.version')}</span>
                  <Input
                    value={form.version}
                    onChange={(event) => setForm({ ...form, version: event.target.value })}
                    placeholder="1.1"
                    required
                  />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.legal.titleEs')}</span>
                  <Input
                    value={form.titleEs}
                    onChange={(event) => setForm({ ...form, titleEs: event.target.value })}
                    required
                  />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.legal.titleEn')}</span>
                  <Input
                    value={form.titleEn}
                    onChange={(event) => setForm({ ...form, titleEn: event.target.value })}
                    required
                  />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.legal.effectiveAt')}</span>
                  <Input
                    type="datetime-local"
                    value={form.effectiveAt}
                    onChange={(event) =>
                      setForm({ ...form, effectiveAt: event.target.value })
                    }
                    required
                  />
                </label>
                <div className="grid content-start gap-2 pt-6 text-sm">
                  <label className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(event) =>
                        setForm({ ...form, isActive: event.target.checked })
                      }
                    />
                    {t('content.legal.activeHelp')}
                  </label>
                  <label className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.requiresReacceptance}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          requiresReacceptance: event.target.checked,
                        })
                      }
                    />
                    {t('content.legal.requiresReacceptance')}
                  </label>
                </div>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <MarkdownEditor
                  id="legal-content-es"
                  label={t('content.legal.contentEs')}
                  value={form.contentEs}
                  onChange={(contentEs) => setForm({ ...form, contentEs })}
                />
                <MarkdownEditor
                  id="legal-content-en"
                  label={t('content.legal.contentEn')}
                  value={form.contentEn}
                  onChange={(contentEn) => setForm({ ...form, contentEn })}
                />
              </div>

              {actionError ? (
                <p
                  role="alert"
                  className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
                >
                  {t('content.actionError')}
                </p>
              ) : null}

              <DialogFooter>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setForm(null)}
                  disabled={saving}
                >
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
        description={t('content.legal.deleteBody')}
        confirmLabel={t('content.delete')}
        cancelLabel={t('common:cancel')}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void remove()}
      />
    </div>
  )
}
