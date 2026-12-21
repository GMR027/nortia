import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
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
import { supabase } from '../../lib/supabase'
import type { PoiCategoryRow } from '../../lib/types'

const ICONS = [
  'fuel',
  'hospital',
  'landmark',
  'pill',
  'utensils',
  'bed',
  'shopping-cart',
  'banknote',
  'trees',
  'binoculars',
  'square-parking',
  'zap',
  'map-pin',
]

type CategoryForm = {
  id: string | null
  slug: string
  nameEs: string
  nameEn: string
  icon: string
  sortOrder: string
  isActive: boolean
}

function emptyForm(): CategoryForm {
  return {
    id: null,
    slug: '',
    nameEs: '',
    nameEn: '',
    icon: 'map-pin',
    sortOrder: '100',
    isActive: true,
  }
}

function formFromRow(row: PoiCategoryRow): CategoryForm {
  return {
    id: row.id,
    slug: row.slug,
    nameEs: row.name_es,
    nameEn: row.name_en,
    icon: row.icon,
    sortOrder: String(row.sort_order),
    isActive: row.is_active,
  }
}

export function CategoriesTab() {
  const { t } = useTranslation(['admin', 'common'])
  const [rows, setRows] = useState<PoiCategoryRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [form, setForm] = useState<CategoryForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<PoiCategoryRow | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)
    const { data, error: queryError } = await supabase
      .from('poi_categories')
      .select('*')
      .is('user_id', null)
      .order('sort_order')
    if (queryError) {
      setError(true)
      setRows([])
    } else {
      setRows((data ?? []) as PoiCategoryRow[])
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
      slug: form.slug.trim(),
      name_es: form.nameEs.trim(),
      name_en: form.nameEn.trim(),
      icon: form.icon,
      sort_order: Number(form.sortOrder) || 0,
      is_active: form.isActive,
    }
    const { error: saveError } = form.id
      ? await supabase
          .from('poi_categories')
          .update(payload)
          .eq('id', form.id)
          .is('user_id', null)
      : await supabase.from('poi_categories').insert(payload)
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
    setBusy(true)
    setActionError(false)
    const { error: deleteError } = await supabase
      .from('poi_categories')
      .delete()
      .eq('id', deleteTarget.id)
      .is('user_id', null)
    setBusy(false)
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
        <p className="text-sm text-map-muted">{t('content.categories.help')}</p>
        <Button type="button" onClick={() => setForm(emptyForm())}>
          <Plus aria-hidden="true" size={17} />
          {t('content.categories.new')}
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
            <table className="w-full min-w-[44rem] border-collapse text-left">
              <thead className="border-b border-map-border text-xs uppercase tracking-wide text-map-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">{t('content.categories.name')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.categories.slug')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.categories.icon')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.categories.sortOrder')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.status')}</th>
                  <th className="px-4 py-3 text-right font-semibold">{t('content.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-map-border/70">
                {loading ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-map-muted">{t('common:loading')}</td></tr>
                ) : error ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center"><div className="grid justify-items-center gap-3 text-sm text-danger">{t('content.error')}<Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t('common:retry')}</Button></div></td></tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-map-muted">{t('content.empty')}</td></tr>
                ) : rows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-map-primary/40">
                    <td className="px-4 py-3 text-sm font-semibold">
                      {row.name_es}
                      <span className="mt-0.5 block text-xs text-map-muted">{row.name_en}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-map-muted">{row.slug}</td>
                    <td className="px-4 py-3 text-sm">{row.icon}</td>
                    <td className="px-4 py-3 text-sm">{row.sort_order}</td>
                    <td className="px-4 py-3"><Badge tone={row.is_active ? 'success' : 'neutral'}>{row.is_active ? t('content.active') : t('content.inactive')}</Badge></td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button type="button" size="sm" variant="ghost" onClick={() => setForm(formFromRow(row))}>
                          <Pencil aria-hidden="true" size={16} />
                          {t('content.edit')}
                        </Button>
                        <Button type="button" size="icon" variant="ghost" className="text-danger hover:bg-danger/10 hover:text-danger" aria-label={t('content.delete')} onClick={() => setDeleteTarget(row)}>
                          <Trash2 aria-hidden="true" size={16} />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={Boolean(form)} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent title={form?.id ? t('content.categories.editTitle') : t('content.categories.newTitle')} description={t('content.categories.formHelp')}>
          {form ? (
            <div className="grid gap-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1.5"><span className="text-sm font-semibold">{t('content.categories.slug')}</span><Input value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} placeholder="gas_station" required /></label>
                <label className="grid gap-1.5"><span className="text-sm font-semibold">{t('content.categories.icon')}</span>
                  <select value={form.icon} onChange={(event) => setForm({ ...form, icon: event.target.value })} className="min-h-11 rounded-lg border border-map-border bg-map-primary px-3 text-sm text-map-text">
                    {ICONS.map((icon) => <option key={icon} value={icon}>{icon}</option>)}
                  </select>
                </label>
                <label className="grid gap-1.5"><span className="text-sm font-semibold">{t('content.categories.nameEs')}</span><Input value={form.nameEs} onChange={(event) => setForm({ ...form, nameEs: event.target.value })} required /></label>
                <label className="grid gap-1.5"><span className="text-sm font-semibold">{t('content.categories.nameEn')}</span><Input value={form.nameEn} onChange={(event) => setForm({ ...form, nameEn: event.target.value })} required /></label>
                <label className="grid gap-1.5"><span className="text-sm font-semibold">{t('content.categories.sortOrder')}</span><Input type="number" value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: event.target.value })} required /></label>
              </div>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} />
                {t('content.categories.activeHelp')}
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
                <Button type="button" variant="secondary" onClick={() => setForm(null)} disabled={saving}>{t('common:cancel')}</Button>
                <Button type="button" onClick={() => void save()} disabled={saving}>{saving ? t('content.saving') : t('common:save')}</Button>
              </DialogFooter>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t('content.deleteTitle')}
        description={t('content.categories.deleteBody')}
        confirmLabel={t('content.delete')}
        cancelLabel={t('common:cancel')}
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void remove()}
      />
    </div>
  )
}
