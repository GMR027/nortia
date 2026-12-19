import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { Pencil, Plus, Rocket, Trash2 } from 'lucide-react'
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
import type { AppVersionRow } from '../../lib/types'
import { MarkdownEditor } from './MarkdownEditor'

type VersionForm = {
  id: string | null
  version: string
  notesEs: string
  notesEn: string
  changelogMd: string
  changelogMdEn: string
  releasedAt: string
  isStable: boolean
}

function emptyForm(): VersionForm {
  return {
    id: null,
    version: '',
    notesEs: '',
    notesEn: '',
    changelogMd: '',
    changelogMdEn: '',
    releasedAt: toDateTimeLocal(new Date().toISOString()),
    isStable: false,
  }
}

function formFromRow(row: AppVersionRow): VersionForm {
  return {
    id: row.id,
    version: row.version,
    notesEs: row.notes_es ?? '',
    notesEn: row.notes_en ?? '',
    changelogMd: row.changelog_md ?? '',
    changelogMdEn: row.changelog_md_en ?? '',
    releasedAt: toDateTimeLocal(row.released_at),
    isStable: row.is_stable,
  }
}

export function VersionsTab() {
  const { t } = useTranslation(['admin', 'common'])
  const { locale } = useLocale()
  const [rows, setRows] = useState<AppVersionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [form, setForm] = useState<VersionForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<AppVersionRow | null>(null)
  const [publishTarget, setPublishTarget] = useState<AppVersionRow | null>(null)
  const [busy, setBusy] = useState(false)
  const [minSupportedCode, setMinSupportedCode] = useState('')
  const [minSupportedOriginal, setMinSupportedOriginal] = useState('')
  const [minCodeSaving, setMinCodeSaving] = useState(false)
  const [minCodeError, setMinCodeError] = useState(false)
  const [minCodeSaved, setMinCodeSaved] = useState(false)

  const formatBytes = (bytes: number): string => {
    if (!Number.isFinite(bytes) || bytes <= 0) return '—'
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)
    const { data, error: queryError } = await supabase
      .from('app_versions')
      .select('*')
      .order('released_at', { ascending: false })
    if (queryError) {
      setError(true)
      setRows([])
    } else {
      setRows((data ?? []) as AppVersionRow[])
    }
    const { data: setting } = await supabase
      .from('global_settings')
      .select('key,value')
      .eq('key', 'min_supported_android_version_code')
      .maybeSingle()
    const raw = setting?.value
    const parsed = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw : ''
    setMinSupportedCode(parsed)
    setMinSupportedOriginal(parsed)
    setLoading(false)
  }, [])

  const saveMinSupported = async () => {
    setMinCodeError(false)
    setMinCodeSaved(false)
    const parsed = Number.parseInt(minSupportedCode.trim(), 10)
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setMinCodeError(true)
      return
    }
    setMinCodeSaving(true)
    const { error: saveError } = await supabase
      .from('global_settings')
      .upsert(
        {
          key: 'min_supported_android_version_code',
          value: parsed,
          description:
            'versionCode mínimo de Android que puede seguir usando la app sin actualizar.',
          is_public: true,
        },
        { onConflict: 'key' },
      )
    setMinCodeSaving(false)
    if (saveError) {
      setMinCodeError(true)
      return
    }
    setMinSupportedOriginal(String(parsed))
    setMinSupportedCode(String(parsed))
    setMinCodeSaved(true)
  }

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    if (!form) return
    setSaving(true)
    setActionError(false)
    const payload = {
      version: form.version.trim(),
      notes_es: form.notesEs.trim() || null,
      notes_en: form.notesEn.trim() || null,
      changelog_md: form.changelogMd,
      changelog_md_en: form.changelogMdEn,
      released_at:
        fromDateTimeLocal(form.releasedAt) ?? new Date().toISOString(),
      is_stable: form.isStable,
    }
    const { error: saveError } = form.id
      ? await supabase.from('app_versions').update(payload).eq('id', form.id)
      : await supabase.from('app_versions').insert(payload)
    setSaving(false)
    if (saveError) {
      setActionError(true)
      return
    }
    setForm(null)
    await load()
  }

  const publish = async () => {
    if (!publishTarget) return
    setBusy(true)
    setActionError(false)
    const { error: publishError } = await supabase
      .from('app_versions')
      .update({
        is_stable: true,
        released_at: new Date().toISOString(),
      })
      .eq('id', publishTarget.id)
    setBusy(false)
    setPublishTarget(null)
    if (publishError) {
      setActionError(true)
      return
    }
    await load()
  }

  const remove = async () => {
    if (!deleteTarget) return
    setBusy(true)
    setActionError(false)
    const { error: deleteError } = await supabase
      .from('app_versions')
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
        <p className="text-sm text-map-muted">{t('content.versions.help')}</p>
        <Button type="button" onClick={() => setForm(emptyForm())}>
          <Plus aria-hidden="true" size={17} />
          {t('content.versions.new')}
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
            <table className="w-full min-w-[48rem] border-collapse text-left">
              <thead className="border-b border-map-border text-xs uppercase tracking-wide text-map-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">{t('content.versions.version')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.versions.androidApk')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.versions.notes')}</th>
                  <th className="px-4 py-3 font-semibold">{t('content.versions.releasedAt')}</th>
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
                    <td className="px-4 py-3 text-sm font-semibold">v{row.version}</td>
                    <td className="px-4 py-3 text-sm text-map-muted">
                      {row.android_version_code && row.android_apk_path ? (
                        <div className="grid gap-0.5">
                          <span className="font-semibold text-map-text">
                            {t('content.versions.androidVersionCode')}: {row.android_version_code}
                          </span>
                          <span>
                            {formatBytes(Number(row.android_apk_size_bytes ?? 0))} · {row.android_apk_path}
                          </span>
                          <span className="max-w-xs truncate font-mono text-xs" title={row.android_apk_sha256 ?? ''}>
                            {t('content.versions.androidHash')}: {row.android_apk_sha256?.slice(0, 16) ?? '—'}…
                          </span>
                        </div>
                      ) : (
                        <span>{t('content.versions.androidNoApk')}</span>
                      )}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-sm text-map-muted">
                      <span className="line-clamp-2">{locale === 'en' ? row.notes_en : row.notes_es}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-map-muted">{formatDateTime(row.released_at, locale)}</td>
                    <td className="px-4 py-3">
                      <Badge tone={row.is_stable ? 'success' : 'warning'}>
                        {row.is_stable ? t('content.versions.published') : t('content.versions.draft')}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button type="button" size="sm" variant="ghost" onClick={() => setForm(formFromRow(row))}>
                          <Pencil aria-hidden="true" size={16} />
                          {t('content.edit')}
                        </Button>
                        {!row.is_stable ? (
                          <Button type="button" size="sm" variant="secondary" onClick={() => setPublishTarget(row)}>
                            <Rocket aria-hidden="true" size={16} />
                            {t('content.versions.publish')}
                          </Button>
                        ) : null}
                        {!row.is_stable ? (
                          <Button type="button" size="icon" variant="ghost" className="text-danger hover:bg-danger/10 hover:text-danger" aria-label={t('content.delete')} onClick={() => setDeleteTarget(row)}>
                            <Trash2 aria-hidden="true" size={16} />
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="grid gap-4 p-5">
          <div>
            <h3 className="text-base font-semibold">{t('content.versions.androidTitle')}</h3>
            <p className="mt-1 text-sm text-map-muted">{t('content.versions.androidHelp')}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,18rem)_auto] sm:items-end">
            <label className="grid gap-1.5">
              <span className="text-sm font-semibold">{t('content.versions.androidMinLabel')}</span>
              <Input
                type="number"
                min={1}
                step={1}
                value={minSupportedCode}
                onChange={(event) => {
                  setMinSupportedCode(event.target.value)
                  setMinCodeError(false)
                  setMinCodeSaved(false)
                }}
              />
              <span className="text-xs text-map-muted">
                {t('content.versions.androidMinHint')}
                {minSupportedOriginal
                  ? ` ${t('content.versions.androidMinCurrent', { value: minSupportedOriginal })}`
                  : ''}
              </span>
            </label>
            <Button
              type="button"
              onClick={() => void saveMinSupported()}
              disabled={minCodeSaving || minSupportedCode.trim() === minSupportedOriginal}
            >
              {minCodeSaving
                ? t('content.versions.androidMinSaving')
                : t('content.versions.androidMinSave')}
            </Button>
          </div>
          {minCodeError ? (
            <p role="alert" className="text-sm text-danger">
              {minSupportedCode.trim() === '' || Number.parseInt(minSupportedCode, 10) <= 0
                ? t('content.versions.androidMinInvalid')
                : t('content.versions.androidMinError')}
            </p>
          ) : null}
          {minCodeSaved ? (
            <p role="status" className="text-sm text-success">
              {t('content.versions.androidMinSaved')}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Dialog open={Boolean(form)} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent className="max-w-5xl" title={form?.id ? t('content.versions.editTitle') : t('content.versions.newTitle')} description={t('content.versions.formHelp')}>
          {form ? (
            <div className="grid gap-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.versions.version')}</span>
                  <Input value={form.version} onChange={(event) => setForm({ ...form, version: event.target.value })} placeholder="0.2.0" required />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.versions.releasedAt')}</span>
                  <Input type="datetime-local" value={form.releasedAt} onChange={(event) => setForm({ ...form, releasedAt: event.target.value })} required />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.versions.notesEs')}</span>
                  <Textarea value={form.notesEs} onChange={(event) => setForm({ ...form, notesEs: event.target.value })} />
                </label>
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('content.versions.notesEn')}</span>
                  <Textarea value={form.notesEn} onChange={(event) => setForm({ ...form, notesEn: event.target.value })} />
                </label>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <MarkdownEditor id="version-changelog-es" label={t('content.versions.changelogEs')} value={form.changelogMd} onChange={(changelogMd) => setForm({ ...form, changelogMd })} />
                <MarkdownEditor id="version-changelog-en" label={t('content.versions.changelogEn')} value={form.changelogMdEn} onChange={(changelogMdEn) => setForm({ ...form, changelogMdEn })} />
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
        open={Boolean(publishTarget)}
        title={t('content.versions.publishTitle')}
        description={t('content.versions.publishBody', { version: publishTarget?.version ?? '' })}
        confirmLabel={t('content.versions.publish')}
        cancelLabel={t('common:cancel')}
        busy={busy}
        danger={false}
        onCancel={() => setPublishTarget(null)}
        onConfirm={() => void publish()}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t('content.deleteTitle')}
        description={t('content.versions.deleteBody')}
        confirmLabel={t('content.delete')}
        cancelLabel={t('common:cancel')}
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void remove()}
      />
    </div>
  )
}
