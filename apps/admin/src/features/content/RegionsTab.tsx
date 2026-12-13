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
import { formatDateTime } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import type { OfflineRegionRow } from '../../lib/types'

type RegionForm = {
  id: string | null
  slug: string
  nameEs: string
  nameEn: string
  countryCode: string
  version: string
  sizeBytes: string
  sourceUrl: string
  minZoom: string
  maxZoom: string
  minLng: string
  minLat: string
  maxLng: string
  maxLat: string
  isActive: boolean
}

function emptyForm(): RegionForm {
  return {
    id: null,
    slug: '',
    nameEs: '',
    nameEn: '',
    countryCode: 'MX',
    version: '1',
    sizeBytes: '0',
    sourceUrl: '',
    minZoom: '6',
    maxZoom: '14',
    minLng: '-110.45',
    minLat: '24.05',
    maxLng: '-110.2',
    maxLat: '24.25',
    isActive: true,
  }
}

function formFromRow(row: OfflineRegionRow): RegionForm {
  return {
    id: row.id,
    slug: row.slug,
    nameEs: row.name_es,
    nameEn: row.name_en,
    countryCode: row.country_code,
    version: row.version,
    sizeBytes: String(row.size_bytes),
    sourceUrl: row.source_url ?? '',
    minZoom: String(row.min_zoom),
    maxZoom: String(row.max_zoom),
    minLng: String(row.min_lng),
    minLat: String(row.min_lat),
    maxLng: String(row.max_lng),
    maxLat: String(row.max_lat),
    isActive: row.is_active,
  }
}

function formatBytes(value: number): string {
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`
  if (value < 1024 * 1024 * 1024) {
    return `${(value / (1024 * 1024)).toFixed(1)} MB`
  }
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export function RegionsTab() {
  const { t } = useTranslation(['admin', 'common'])
  const { locale } = useLocale()
  const [rows, setRows] = useState<OfflineRegionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [form, setForm] = useState<RegionForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<OfflineRegionRow | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)
    const { data, error: queryError } = await supabase
      .from('offline_regions')
      .select('*')
      .is('owner_id', null)
      .order('name_es')
    if (queryError) {
      setError(true)
      setRows([])
    } else {
      setRows((data ?? []) as OfflineRegionRow[])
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

    const minLng = Number(form.minLng)
    const minLat = Number(form.minLat)
    const maxLng = Number(form.maxLng)
    const maxLat = Number(form.maxLat)
    const minZoom = Number(form.minZoom)
    const maxZoom = Number(form.maxZoom)

    if (
      ![minLng, minLat, maxLng, maxLat, minZoom, maxZoom].every(Number.isFinite) ||
      minLng >= maxLng ||
      minLat >= maxLat ||
      minZoom < 0 ||
      maxZoom > 16 ||
      minZoom > maxZoom
    ) {
      setSaving(false)
      setActionError(true)
      return
    }

    const bounds = `SRID=4326;POLYGON((${minLng} ${minLat}, ${maxLng} ${minLat}, ${maxLng} ${maxLat}, ${minLng} ${maxLat}, ${minLng} ${minLat}))`

    const payload = {
      owner_id: null,
      slug: form.slug.trim(),
      name_es: form.nameEs.trim(),
      name_en: form.nameEn.trim(),
      country_code: form.countryCode.trim().toUpperCase(),
      version: form.version.trim(),
      size_bytes: Math.max(0, Number(form.sizeBytes) || 0),
      source_url: form.sourceUrl.trim() || null,
      min_zoom: minZoom,
      max_zoom: maxZoom,
      bounds,
      is_active: form.isActive,
    }

    const { error: saveError } = form.id
      ? await supabase.from('offline_regions').update(payload).eq('id', form.id)
      : await supabase.from('offline_regions').insert(payload)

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
      .from('offline_regions')
      .delete()
      .eq('id', deleteTarget.id)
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
        <p className="text-sm text-map-muted">{t('content.regions.help')}</p>
        <Button type="button" onClick={() => setForm(emptyForm())}>
          <Plus aria-hidden="true" size={17} />
          {t('content.regions.new')}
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
            <table className="w-full min-w-[52rem] border-collapse text-left">
              <thead className="border-b border-map-border text-xs uppercase tracking-wide text-map-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">{t('content.regions.name')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.regions.slug')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.regions.version')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.regions.zooms')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.regions.size')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.status')}</th>
                  <th className="px-4 py-3 text-right font-semibold">{t('content.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-map-border/70">
                {loading ? (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-map-muted">{t('common:loading')}</td></tr>
                ) : error ? (
                  <tr><td colSpan={7} className="px-4 py-8 text-center"><div className="grid justify-items-center gap-3 text-sm text-danger">{t('content.error')}<Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t('common:retry')}</Button></div></td></tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-map-muted">{t('content.empty')}</td></tr>
                ) : rows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-map-primary/40">
                    <td className="px-4 py-3 text-sm font-semibold">
                      {locale === 'en' ? row.name_en : row.name_es}
                      <span className="mt-0.5 block text-xs text-map-muted">{formatDateTime(row.created_at, locale)}</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-map-muted">{row.slug}</td>
                    <td className="px-4 py-3 text-sm">{row.version}</td>
                    <td className="px-4 py-3 text-sm text-map-muted">{row.min_zoom}–{row.max_zoom}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm">{formatBytes(row.size_bytes)}</td>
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
        <DialogContent className="max-w-4xl" title={form?.id ? t('content.regions.editTitle') : t('content.regions.newTitle')} description={t('content.regions.formHelp')}>
          {form ? (
            <div className="grid gap-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1.5"><span className="text-sm font-semibold">{t('content.regions.slug')}</span><Input value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} placeholder="la-paz" required /></label>
                <label className="grid gap-1.5"><span className="text-sm font-semibold">{t('content.regions.country')}</span><Input value={form.countryCode} onChange={(event) => setForm({ ...form, countryCode: event.target.value })} maxLength={2} required /></label>
                <label className="grid gap-1.5"><span className="text-sm font-semibold">{t('content.regions.nameEs')}</span><Input value={form.nameEs} onChange={(event) => setForm({ ...form, nameEs: event.target.value })} required /></label>
                <label className="grid gap-1.5"><span className="text-sm font-semibold">{t('content.regions.nameEn')}</span><Input value={form.nameEn} onChange={(event) => setForm({ ...form, nameEn: event.target.value })} required /></label>
                <label className="grid gap-1.5"><span className="text-sm font-semibold">{t('content.regions.version')}</span><Input value={form.version} onChange={(event) => setForm({ ...form, version: event.target.value })} required /></label>
                <label className="grid gap-1.5"><span className="text-sm font-semibold">{t('content.regions.size')}</span><Input type="number" min="0" value={form.sizeBytes} onChange={(event) => setForm({ ...form, sizeBytes: event.target.value })} required /></label>
                <label className="grid gap-1.5"><span className="text-sm font-semibold">{t('content.regions.minZoom')}</span><Input type="number" min="0" max="16" value={form.minZoom} onChange={(event) => setForm({ ...form, minZoom: event.target.value })} required /></label>
                <label className="grid gap-1.5"><span className="text-sm font-semibold">{t('content.regions.maxZoom')}</span><Input type="number" min="0" max="16" value={form.maxZoom} onChange={(event) => setForm({ ...form, maxZoom: event.target.value })} required /></label>
                <label className="grid gap-1.5"><span className="text-sm font-semibold">{t('content.regions.sourceUrl')}</span><Input value={form.sourceUrl} onChange={(event) => setForm({ ...form, sourceUrl: event.target.value })} placeholder="https://…" /></label>
              </div>

              <fieldset className="grid gap-3 rounded-xl border border-map-border p-3">
                <legend className="px-1 text-sm font-semibold">{t('content.regions.bounds')}</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1.5"><span className="text-xs text-map-muted">{t('content.regions.minLng')}</span><Input type="number" step="any" value={form.minLng} onChange={(event) => setForm({ ...form, minLng: event.target.value })} required /></label>
                  <label className="grid gap-1.5"><span className="text-xs text-map-muted">{t('content.regions.minLat')}</span><Input type="number" step="any" value={form.minLat} onChange={(event) => setForm({ ...form, minLat: event.target.value })} required /></label>
                  <label className="grid gap-1.5"><span className="text-xs text-map-muted">{t('content.regions.maxLng')}</span><Input type="number" step="any" value={form.maxLng} onChange={(event) => setForm({ ...form, maxLng: event.target.value })} required /></label>
                  <label className="grid gap-1.5"><span className="text-xs text-map-muted">{t('content.regions.maxLat')}</span><Input type="number" step="any" value={form.maxLat} onChange={(event) => setForm({ ...form, maxLat: event.target.value })} required /></label>
                </div>
              </fieldset>

              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} />
                {t('content.regions.activeHelp')}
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
        description={t('content.regions.deleteBody')}
        confirmLabel={t('content.delete')}
        cancelLabel={t('common:cancel')}
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void remove()}
      />
    </div>
  )
}
