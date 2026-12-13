import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { Ban, Eye, LoaderCircle, Search, Trash2, Undo2 } from 'lucide-react'
import { useAdminAuth } from '../auth/AdminAuthContext'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogFooter,
} from '../../components/ui/dialog'
import { Input } from '../../components/ui/input'
import { Switch } from '../../components/ui/switch'
import { Textarea } from '../../components/ui/textarea'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table'
import { supabase } from '../../lib/supabase'
import type { AdminUserRow } from '../../lib/types'
import { UserDetailDialog } from './UserDetailDialog'

const PAGE_SIZE = 50

function formatDate(value: string | null, locale: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(locale === 'en' ? 'en' : 'es', {
    dateStyle: 'medium',
  }).format(date)
}

function roleLabel(
  role: AdminUserRow['role'],
  t: (key: string) => string,
): string {
  if (role === 'super_admin') return t('admin:users.roleSuper')
  if (role === 'admin') return t('admin:users.roleAdmin')
  return t('admin:users.roleUser')
}

export function UsersPage() {
  const { t } = useTranslation(['admin', 'common'])
  const { locale } = useLocale()
  const { profile } = useAdminAuth()
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(0)
  const [rows, setRows] = useState<AdminUserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [actionError, setActionError] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [banTarget, setBanTarget] = useState<AdminUserRow | null>(null)
  const [banReason, setBanReason] = useState('')
  const [banDuration, setBanDuration] = useState<'24' | '168' | '720' | 'permanent'>('24')
  const [banBusy, setBanBusy] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(0)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)

    const { data, error: rpcError } = await supabase.rpc('admin_users', {
      p_search: debouncedSearch || null,
      p_limit: PAGE_SIZE,
      p_offset: page * PAGE_SIZE,
    })

    if (rpcError) {
      setError(true)
      setRows([])
    } else {
      setRows((data ?? []) as AdminUserRow[])
    }
    setLoading(false)
  }, [debouncedSearch, page])

  useEffect(() => {
    void load()
  }, [load])

  const notify = (key: string) => {
    setNotice(t(`admin:${key}`))
    setActionError(false)
    setError(false)
  }

  const failAction = () => {
    setNotice(null)
    setActionError(true)
    setError(false)
  }

  const togglePremium = async (row: AdminUserRow, value: boolean) => {
    setBusyId(row.user_id)
    setNotice(null)
    setActionError(false)

    const { error: rpcError } = await supabase.rpc('admin_set_premium', {
      p_user_id: row.user_id,
      p_value: value,
    })

    setBusyId(null)

    if (rpcError) {
      failAction()
      return
    }

    setRows((current) =>
      current.map((item) =>
        item.user_id === row.user_id
          ? { ...item, is_premium: value }
          : item,
      ),
    )
    notify(value ? 'users.premiumOn' : 'users.premiumOff')
  }

  const toggleAdmin = async (row: AdminUserRow, value: boolean) => {
    setBusyId(row.user_id)
    setNotice(null)
    setActionError(false)

    const { error: rpcError } = await supabase.rpc('admin_set_role', {
      p_user_id: row.user_id,
      p_role: value ? 'admin' : 'user',
    })

    setBusyId(null)

    if (rpcError) {
      failAction()
      return
    }

    const nextRole = value ? 'admin' : 'user'
    setRows((current) =>
      current.map((item) =>
        item.user_id === row.user_id
          ? {
              ...item,
              role: nextRole,
              is_admin: value,
            }
          : item,
      ),
    )
    notify('users.roleUpdated')
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setNotice(null)
    setActionError(false)

    const { data, error: functionError } = await supabase.functions.invoke<{
      deleted?: boolean
      error?: string
    }>('admin-delete-user', {
      body: { user_id: deleteTarget.user_id },
    })

    setDeleting(false)

    if (functionError || data?.error || !data?.deleted) {
      failAction()
      setDeleteTarget(null)
      return
    }

    setDeleteTarget(null)
    notify('users.deleteSuccess')
    await load()
  }

  const submitBan = async () => {
    if (!banTarget) return
    const unban = banTarget.is_banned
    if (!unban && banReason.trim().length < 4) return

    setBanBusy(true)
    setNotice(null)
    setActionError(false)

    const { data, error: functionError } = await supabase.functions.invoke<{
      banned?: boolean
      unbanned?: boolean
      error?: string
    }>('admin-ban-user', {
      body: unban
        ? { user_id: banTarget.user_id, action: 'unban' }
        : {
            user_id: banTarget.user_id,
            action: 'ban',
            duration_hours:
              banDuration === 'permanent' ? null : Number(banDuration),
            reason: banReason.trim(),
          },
    })

    setBanBusy(false)

    if (
      functionError ||
      data?.error ||
      (unban ? !data?.unbanned : !data?.banned)
    ) {
      failAction()
      return
    }

    setBanTarget(null)
    setBanReason('')
    setBanDuration('24')
    notify(unban ? 'users.unbanned' : 'users.banned')
    await load()
  }

  const canDelete = (row: AdminUserRow) => {
    if (!profile || row.user_id === profile.id) return false
    if (row.role === 'super_admin') return false
    if (profile.role === 'admin' && row.role === 'admin') return false
    return true
  }

  const canBan = (row: AdminUserRow) =>
    profile !== null && row.user_id !== profile.id && row.role === 'user'

  const canToggleAdmin = (row: AdminUserRow) =>
    profile?.role === 'super_admin' &&
    row.role !== 'super_admin' &&
    row.user_id !== profile.id

  return (
    <div className="mx-auto w-full max-w-7xl">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
          {t('admin:eyebrow')}
        </p>
        <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
          {t('admin:users.title')}
        </h1>
        <p className="mt-2 text-base text-map-muted">
          {t('admin:users.subtitle')}
        </p>
      </header>

      {notice ? (
        <p
          role="status"
          className="mt-4 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm text-success"
        >
          {notice}
        </p>
      ) : null}

      {actionError ? (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {t('admin:users.actionError')}
        </p>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          <span>{t('admin:users.error')}</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void load()}
          >
            {t('admin:users.retry')}
          </Button>
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap items-end gap-3">
        <label className="grid min-w-64 flex-1 gap-1.5">
          <span className="text-sm font-semibold">
            {t('admin:users.search')}
          </span>
          <span className="relative">
            <Search
              aria-hidden="true"
              size={17}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-map-muted"
            />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('admin:users.searchPlaceholder')}
              className="pl-9"
            />
          </span>
        </label>
      </div>

      <div className="mt-5 grid gap-3 md:hidden">
        {loading ? (
          <Card>
            <CardContent className="flex items-center gap-2 text-sm text-map-muted">
              <LoaderCircle
                aria-hidden="true"
                size={17}
                className="animate-spin"
              />
              {t('admin:users.loading')}
            </CardContent>
          </Card>
        ) : rows.length === 0 ? (
          <Card>
            <CardContent className="text-center text-sm text-map-muted">
              {t('admin:users.empty')}
            </CardContent>
          </Card>
        ) : (
          rows.map((row) => (
            <Card key={row.user_id}>
              <CardContent className="grid gap-4 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {row.email ?? '—'}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-map-muted">
                      {row.username
                        ? `@${row.username}`
                        : t('admin:users.noUsername')}
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1">
                    <Badge
                      tone={
                        row.role === 'super_admin'
                          ? 'accent'
                          : row.role === 'admin'
                            ? 'success'
                            : 'neutral'
                      }
                    >
                      {roleLabel(row.role, t)}
                    </Badge>
                    {row.is_banned ? (
                      <Badge tone="danger">{t('admin:users.bannedBadge')}</Badge>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-map-muted">
                    {t('admin:users.premium')}
                  </span>
                  <Switch
                    checked={row.is_premium}
                    disabled={busyId === row.user_id}
                    onCheckedChange={(value) => void togglePremium(row, value)}
                    aria-label={`${t('admin:users.premium')} ${
                      row.email ?? row.user_id
                    }`}
                  />
                </div>

                {canToggleAdmin(row) ? (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm text-map-muted">
                      {t('admin:users.role')}
                    </span>
                    <Switch
                      checked={row.role === 'admin'}
                      disabled={busyId === row.user_id}
                      onCheckedChange={(value) => void toggleAdmin(row, value)}
                      aria-label={`${t('admin:users.role')} ${
                        row.email ?? row.user_id
                      }`}
                    />
                  </div>
                ) : null}

                <dl className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-map-muted">
                      {t('admin:users.created')}
                    </dt>
                    <dd className="mt-0.5 font-semibold">
                      {formatDate(row.created_at, locale)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-map-muted">
                      {t('admin:users.lastAccess')}
                    </dt>
                    <dd className="mt-0.5 font-semibold">
                      {row.last_sign_in_at
                        ? formatDate(row.last_sign_in_at, locale)
                        : t('admin:users.lastAccessNever')}
                    </dd>
                  </div>
                </dl>

                <div className="flex justify-end gap-1 border-t border-map-border pt-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setDetailId(row.user_id)}
                  >
                    <Eye aria-hidden="true" size={16} />
                    {t('admin:users.detail')}
                  </Button>
                  {canBan(row) ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setBanTarget(row)
                        setBanReason('')
                        setBanDuration('24')
                        setActionError(false)
                      }}
                      className={
                        row.is_banned
                          ? 'text-success hover:bg-success/10 hover:text-success'
                          : 'text-warning hover:bg-warning/10 hover:text-warning'
                      }
                    >
                      {row.is_banned ? (
                        <Undo2 aria-hidden="true" size={16} />
                      ) : (
                        <Ban aria-hidden="true" size={16} />
                      )}
                      {row.is_banned
                        ? t('admin:users.unban')
                        : t('admin:users.ban')}
                    </Button>
                  ) : null}
                  {canDelete(row) ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(row)}
                      className="text-danger hover:bg-danger/10 hover:text-danger"
                    >
                      <Trash2 aria-hidden="true" size={16} />
                      {t('admin:users.delete')}
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <Card className="mt-5 hidden md:block">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('admin:users.email')}</TableHead>
                <TableHead>{t('admin:users.username')}</TableHead>
                <TableHead>{t('admin:users.premium')}</TableHead>
                <TableHead>{t('admin:users.role')}</TableHead>
                <TableHead>{t('admin:users.created')}</TableHead>
                <TableHead>{t('admin:users.lastAccess')}</TableHead>
                <TableHead className="text-right">
                  {t('admin:users.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center">
                    <span className="inline-flex items-center gap-2 text-map-muted">
                      <LoaderCircle
                        aria-hidden="true"
                        size={17}
                        className="animate-spin"
                      />
                      {t('admin:users.loading')}
                    </span>
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-map-muted">
                    {t('admin:users.empty')}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.user_id}>
                    <TableCell>
                      <span className="font-semibold">
                        {row.email ?? '—'}
                      </span>
                      {row.display_name ? (
                        <span className="mt-0.5 block text-xs text-map-muted">
                          {row.display_name}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      {row.username ? `@${row.username}` : '—'}
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={row.is_premium}
                        disabled={busyId === row.user_id}
                        onCheckedChange={(value) =>
                          void togglePremium(row, value)
                        }
                        aria-label={`${t('admin:users.premium')} ${
                          row.email ?? row.user_id
                        }`}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          tone={
                            row.role === 'super_admin'
                              ? 'accent'
                              : row.role === 'admin'
                                ? 'success'
                                : 'neutral'
                          }
                        >
                          {roleLabel(row.role, t)}
                        </Badge>
                        {row.is_banned ? (
                          <Badge
                            tone="danger"
                            title={row.ban_reason ?? undefined}
                          >
                            {t('admin:users.bannedBadge')}
                          </Badge>
                        ) : null}
                        {canToggleAdmin(row) ? (
                          <Switch
                            checked={row.role === 'admin'}
                            disabled={busyId === row.user_id}
                            onCheckedChange={(value) =>
                              void toggleAdmin(row, value)
                            }
                            aria-label={`${t('admin:users.role')} ${
                              row.email ?? row.user_id
                            }`}
                          />
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>{formatDate(row.created_at, locale)}</TableCell>
                    <TableCell>
                      {row.last_sign_in_at
                        ? formatDate(row.last_sign_in_at, locale)
                        : t('admin:users.lastAccessNever')}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t('admin:users.detail')}
                          onClick={() => setDetailId(row.user_id)}
                        >
                          <Eye aria-hidden="true" size={17} />
                        </Button>
                        {canBan(row) ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={
                              row.is_banned
                                ? t('admin:users.unban')
                                : t('admin:users.ban')
                            }
                            title={
                              row.is_banned
                                ? t('admin:users.unban')
                                : t('admin:users.ban')
                            }
                            onClick={() => {
                              setBanTarget(row)
                              setBanReason('')
                              setBanDuration('24')
                              setActionError(false)
                            }}
                            className={
                              row.is_banned
                                ? 'text-success hover:bg-success/10 hover:text-success'
                                : 'text-warning hover:bg-warning/10 hover:text-warning'
                            }
                          >
                            {row.is_banned ? (
                              <Undo2 aria-hidden="true" size={17} />
                            ) : (
                              <Ban aria-hidden="true" size={17} />
                            )}
                          </Button>
                        ) : null}
                        {canDelete(row) ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={t('admin:users.delete')}
                            onClick={() => setDeleteTarget(row)}
                            className="text-danger hover:bg-danger/10 hover:text-danger"
                          >
                            <Trash2 aria-hidden="true" size={17} />
                          </Button>
                        ) : null}
                      </div>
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
          {t('admin:users.page', { page: page + 1 })}
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={page === 0 || loading}
            onClick={() => setPage((current) => Math.max(0, current - 1))}
          >
            {t('admin:users.previous')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={rows.length < PAGE_SIZE || loading}
            onClick={() => setPage((current) => current + 1)}
          >
            {t('admin:users.next')}
          </Button>
        </div>
      </div>

      <UserDetailDialog
        userId={detailId}
        onClose={() => setDetailId(null)}
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent
          title={t('admin:users.confirmDeleteTitle')}
          description={
            deleteTarget
              ? t('admin:users.confirmDeleteBody', {
                  email: deleteTarget.email ?? deleteTarget.user_id,
                })
              : undefined
          }
        >
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              {t('common:cancel')}
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={() => void confirmDelete()}
              disabled={deleting}
            >
              {deleting
                ? t('admin:users.deleting')
                : t('admin:users.confirmDelete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(banTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setBanTarget(null)
            setBanReason('')
            setBanDuration('24')
          }
        }}
      >
        <DialogContent
          title={
            banTarget?.is_banned
              ? t('admin:users.unbanTitle')
              : t('admin:users.banTitle')
          }
          description={
            banTarget?.is_banned
              ? t('admin:users.unbanBody', {
                  email: banTarget.email ?? banTarget.user_id,
                })
              : t('admin:users.banBody', {
                  email: banTarget?.email ?? '',
                })
          }
        >
          {banTarget ? (
            <div className="grid gap-4">
              {banTarget.is_banned ? (
                <div className="rounded-xl border border-map-border bg-map-primary p-4 text-sm">
                  <p className="font-semibold">
                    {t('admin:users.banReason')}: {banTarget.ban_reason ?? '—'}
                  </p>
                  <p className="mt-1 text-map-muted">
                    {banTarget.ban_expires_at
                      ? t('admin:users.banUntil', {
                          date: formatDate(banTarget.ban_expires_at, locale),
                        })
                      : t('admin:users.banPermanent')}
                  </p>
                </div>
              ) : (
                <>
                  <label className="grid gap-1.5">
                    <span className="text-sm font-semibold">
                      {t('admin:users.banReason')}
                    </span>
                    <Textarea
                      value={banReason}
                      onChange={(event) => setBanReason(event.target.value)}
                      placeholder={t('admin:users.banReasonPlaceholder')}
                      minLength={4}
                      required
                    />
                  </label>
                  <label className="grid gap-1.5">
                    <span className="text-sm font-semibold">
                      {t('admin:users.banDuration')}
                    </span>
                    <select
                      value={banDuration}
                      onChange={(event) =>
                        setBanDuration(
                          event.target.value as
                            | '24'
                            | '168'
                            | '720'
                            | 'permanent',
                        )
                      }
                      className="min-h-11 rounded-lg border border-map-border bg-map-primary px-3 text-sm text-map-text"
                    >
                      <option value="24">
                        {t('admin:users.banDurations.hours24')}
                      </option>
                      <option value="168">
                        {t('admin:users.banDurations.days7')}
                      </option>
                      <option value="720">
                        {t('admin:users.banDurations.days30')}
                      </option>
                      <option value="permanent">
                        {t('admin:users.banDurations.permanent')}
                      </option>
                    </select>
                  </label>
                </>
              )}

              {actionError ? (
                <p
                  role="alert"
                  className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
                >
                  {t('admin:users.banError')}
                </p>
              ) : null}

              <DialogFooter>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setBanTarget(null)
                    setBanReason('')
                    setBanDuration('24')
                  }}
                  disabled={banBusy}
                >
                  {t('common:cancel')}
                </Button>
                <Button
                  type="button"
                  variant={banTarget.is_banned ? 'default' : 'danger'}
                  onClick={() => void submitBan()}
                  disabled={
                    banBusy ||
                    (!banTarget.is_banned && banReason.trim().length < 4)
                  }
                >
                  {banBusy
                    ? t('admin:users.banSaving')
                    : banTarget.is_banned
                      ? t('admin:users.unban')
                      : t('admin:users.banConfirm')}
                </Button>
              </DialogFooter>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
