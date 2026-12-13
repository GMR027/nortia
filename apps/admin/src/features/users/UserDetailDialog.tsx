import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { LoaderCircle } from 'lucide-react'
import {
  Dialog,
  DialogContent,
} from '../../components/ui/dialog'
import { Badge } from '../../components/ui/badge'
import { supabase } from '../../lib/supabase'
import type { AdminUserDetail } from '../../lib/types'

function formatDate(value: string | null, locale: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(locale === 'en' ? 'en' : 'es', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function UserDetailDialog({
  userId,
  onClose,
}: {
  userId: string | null
  onClose: () => void
}) {
  const { t } = useTranslation(['admin', 'common'])
  const { locale } = useLocale()
  const [detail, setDetail] = useState<AdminUserDetail | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!userId) {
      setDetail(null)
      return
    }

    let active = true
    setLoading(true)
    setDetail(null)

    void supabase
      .rpc('admin_user_detail', { p_user_id: userId })
      .then(({ data, error }) => {
        if (!active) return
        if (!error) setDetail(data as AdminUserDetail)
        setLoading(false)
      })

    return () => {
      active = false
    }
  }, [userId])

  return (
    <Dialog open={Boolean(userId)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={t('admin:users.detailTitle')}
        description={detail?.email ?? undefined}
      >
        {loading ? (
          <p className="flex items-center gap-2 text-sm text-map-muted">
            <LoaderCircle
              aria-hidden="true"
              size={17}
              className="animate-spin"
            />
            {t('common:loading')}
          </p>
        ) : detail ? (
          <div className="grid gap-4">
            <div>
              <p className="text-body font-semibold">
                {detail.display_name || detail.username || detail.email}
              </p>
              <p className="mt-1 text-sm text-map-muted">
                {detail.username
                  ? `@${detail.username}`
                  : t('admin:users.noUsername')}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge
                tone={
                  detail.role === 'super_admin'
                    ? 'accent'
                    : detail.role === 'admin'
                      ? 'success'
                      : 'neutral'
                }
              >
                {detail.role === 'super_admin'
                  ? t('admin:users.roleSuper')
                  : detail.role === 'admin'
                    ? t('admin:users.roleAdmin')
                    : t('admin:users.roleUser')}
              </Badge>
              <Badge tone={detail.is_premium ? 'warning' : 'neutral'}>
                {detail.is_premium
                  ? t('admin:users.premiumBadge')
                  : t('admin:users.freeBadge')}
              </Badge>
              {detail.is_banned ? (
                <Badge tone="danger">{t('admin:users.bannedBadge')}</Badge>
              ) : null}
            </div>

            {detail.is_banned ? (
              <div className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
                <p className="font-semibold">
                  {t('admin:users.banReason')}: {detail.ban_reason ?? '—'}
                </p>
                <p className="mt-1">
                  {detail.ban_expires_at
                    ? t('admin:users.banUntil', {
                        date: formatDate(detail.ban_expires_at, locale),
                      })
                    : t('admin:users.banPermanent')}
                </p>
              </div>
            ) : null}

            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-map-muted">{t('admin:users.created')}</dt>
                <dd className="mt-0.5 font-semibold">
                  {formatDate(detail.created_at, locale)}
                </dd>
              </div>
              <div>
                <dt className="text-map-muted">
                  {t('admin:users.lastAccess')}
                </dt>
                <dd className="mt-0.5 font-semibold">
                  {detail.last_sign_in_at
                    ? formatDate(detail.last_sign_in_at, locale)
                    : t('admin:users.lastAccessNever')}
                </dd>
              </div>
            </dl>

            <div className="grid grid-cols-2 gap-3">
              {[
                ['places', detail.places],
                ['photos', detail.photos],
                ['tracks', detail.tracks],
                ['openTickets', detail.open_tickets],
              ].map(([key, value]) => (
                <div
                  key={String(key)}
                  data-testid={`user-detail-${key}`}
                  className="rounded-xl border border-map-border bg-map-primary p-3"
                >
                  <p className="text-xs text-map-muted">
                    {t(`admin:users.${key}`)}
                  </p>
                  <p className="mt-1 text-body font-semibold">
                    {Number(value).toLocaleString(
                      locale === 'en' ? 'en' : 'es-MX',
                    )}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-sm text-map-muted">
            {t('admin:users.actionError')}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
