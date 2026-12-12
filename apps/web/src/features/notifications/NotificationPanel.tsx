import { useEffect, useMemo, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import {
  BellOff,
  Car,
  CheckCheck,
  Clock,
  Info,
  RefreshCw,
  Settings,
  Sparkles,
  Tag,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useLocale } from '@nortia/shared/i18n'
import { useNotifications } from './NotificationsContext'
import { enabledCategories } from './preferences'
import { groupNotifications, type NotificationGroupKey } from './grouping'
import {
  localizedBody,
  localizedTitle,
  type NotificationCategory,
  type NotificationRow,
} from './types'

const CATEGORY_ICONS: Record<NotificationCategory, LucideIcon> = {
  system: Info,
  traffic: Car,
  updates: Sparkles,
  social: Users,
  promotions: Tag,
}

const GROUP_KEYS: Record<NotificationGroupKey, string> = {
  today: 'groupToday',
  yesterday: 'groupYesterday',
  week: 'groupWeek',
  earlier: 'groupEarlier',
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

function formatNotificationTime(
  createdAt: string,
  locale: string,
  now: Date,
): string {
  const date = new Date(createdAt)
  if (Number.isNaN(date.getTime())) return ''

  const today = new Date(now)
  const sameDay = dateKey(date) === dateKey(today)

  return new Intl.DateTimeFormat(locale === 'en' ? 'en' : 'es', {
    ...(sameDay
      ? { hour: '2-digit', minute: '2-digit' }
      : { day: 'numeric', month: 'short' }),
  }).format(date)
}

function NotificationItem({
  notification,
  onSelect,
}: {
  notification: NotificationRow
  onSelect: (notification: NotificationRow) => void
}) {
  const { locale } = useLocale()
  const now = new Date()
  const Icon = CATEGORY_ICONS[notification.category] ?? Info
  const unread = !notification.read_at

  return (
    <button
      type="button"
      onClick={() => onSelect(notification)}
      className={`flex w-full items-start gap-3 rounded-xl border px-3 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
        unread
          ? 'border-mercedes-accent/35 bg-map-primary/80 hover:border-mercedes-accent/60'
          : 'border-transparent bg-transparent hover:bg-map-primary/60'
      }`}
    >
      <span
        aria-hidden="true"
        className={`mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full ${
          unread
            ? 'bg-mercedes-accent text-accent-contrast'
            : 'bg-map-surface text-map-muted'
        }`}
      >
        <Icon size={18} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span
            className={`block text-base font-semibold leading-snug ${
              unread ? 'text-map-text' : 'text-map-muted'
            }`}
          >
            {localizedTitle(notification, locale)}
          </span>
          {unread ? (
            <span
              aria-hidden="true"
              className="mt-1 size-2 shrink-0 rounded-full bg-mercedes-accent"
            />
          ) : null}
        </span>
        <span className="mt-1 block text-sm leading-relaxed text-map-muted">
          {localizedBody(notification, locale)}
        </span>
        <span className="mt-1.5 block text-xs font-medium uppercase tracking-wide text-map-muted/80">
          {formatNotificationTime(notification.created_at, locale, now)}
        </span>
      </span>
    </button>
  )
}

function LoadingRows() {
  return (
    <div className="space-y-2 px-1 py-2" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="flex items-start gap-3 rounded-xl border border-map-border/60 p-3"
        >
          <span className="size-9 shrink-0 animate-pulse rounded-full bg-map-surface" />
          <span className="flex-1 space-y-2">
            <span className="block h-4 w-2/3 animate-pulse rounded bg-map-surface" />
            <span className="block h-3 w-full animate-pulse rounded bg-map-surface" />
          </span>
        </div>
      ))}
    </div>
  )
}

export function NotificationPanel({
  onClose,
  panelRef,
}: {
  onClose: () => void
  panelRef: RefObject<HTMLDivElement | null>
}) {
  const { t } = useTranslation(['notifications', 'common'])
  const navigate = useNavigate()
  const {
    visible,
    preferences,
    unread,
    loading,
    error,
    markRead,
    markAllRead,
    refresh,
  } = useNotifications()
  const [active, setActive] = useState<'all' | NotificationCategory>('all')
  const categories = useMemo(
    () => enabledCategories(preferences),
    [preferences],
  )
  const now = new Date()

  useEffect(() => {
    panelRef.current?.focus()
  }, [panelRef])

  useEffect(() => {
    if (active !== 'all' && !categories.includes(active)) {
      setActive('all')
    }
  }, [active, categories])

  const filtered = useMemo(
    () =>
      active === 'all'
        ? visible
        : visible.filter((notification) => notification.category === active),
    [active, visible],
  )

  const groups = useMemo(
    () => groupNotifications(filtered, now),
    [filtered, now],
  )

  const handleSelect = (notification: NotificationRow) => {
    if (!notification.read_at) {
      void markRead(notification.id)
    }
    onClose()

    if (notification.link_url?.startsWith('/')) {
      navigate(notification.link_url)
    } else if (/^https?:\/\//.test(notification.link_url ?? '')) {
      window.open(notification.link_url as string, '_blank', 'noopener,noreferrer')
    }
  }

  return (
    <div
      id="notification-panel"
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-label={t('notifications:panelTitle')}
      tabIndex={-1}
      className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col overflow-hidden rounded-t-2xl border border-map-border bg-map-elevated text-map-text shadow-panel focus:outline-none sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-[calc(100%+0.5rem)] sm:max-h-[34rem] sm:w-[28rem] sm:rounded-2xl"
    >
      <div className="flex items-start justify-between gap-3 border-b border-map-border/70 px-4 py-3">
        <div>
          <h2 className="text-body font-semibold text-map-text">
            {t('notifications:panelTitle')}
          </h2>
          <p className="mt-0.5 text-sm text-map-muted">
            {t('notifications:panelSubtitle')}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void markAllRead()}
            disabled={unread === 0}
            aria-label={t('notifications:markAllRead')}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-mercedes-accent transition-colors hover:bg-map-primary disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <CheckCheck aria-hidden="true" size={16} />
            <span className="hidden sm:inline">
              {t('notifications:markAllRead')}
            </span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common:close')}
            className="inline-flex size-9 items-center justify-center rounded-lg text-map-muted transition-colors hover:bg-map-primary hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>
      </div>

      <div className="border-b border-map-border/70 px-3 py-2">
        <div
          className="flex flex-wrap gap-2 pb-1"
          role="group"
          aria-label={t('notifications:filtersLabel')}
        >
          <button
            type="button"
            onClick={() => setActive('all')}
            aria-pressed={active === 'all'}
            className={`inline-flex min-h-8 shrink-0 items-center rounded-full border px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
              active === 'all'
                ? 'border-mercedes-accent bg-mercedes-accent text-accent-contrast'
                : 'border-map-border text-map-muted hover:border-mercedes-blue-gray hover:text-map-text'
            }`}
          >
            {t('notifications:filterAll')}
          </button>
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setActive(category)}
              aria-pressed={active === category}
              className={`inline-flex min-h-8 shrink-0 items-center rounded-full border px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                active === category
                  ? 'border-mercedes-accent bg-mercedes-accent text-accent-contrast'
                  : 'border-map-border text-map-muted hover:border-mercedes-blue-gray hover:text-map-text'
              }`}
            >
              {t(`notifications:categories.${category}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {loading ? <LoadingRows /> : null}

        {!loading && error ? (
          <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
            <p className="text-base text-map-muted">{t(error)}</p>
            <button
              type="button"
              onClick={() => void refresh()}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-map-border px-3 text-sm font-semibold text-map-text transition-colors hover:bg-map-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <RefreshCw aria-hidden="true" size={16} />
              {t('notifications:retry')}
            </button>
          </div>
        ) : null}

        {!loading && !error && filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
            <span className="inline-flex size-12 items-center justify-center rounded-full bg-map-surface text-map-muted">
              <BellOff aria-hidden="true" size={22} />
            </span>
            <p className="max-w-[16rem] text-base leading-relaxed text-map-muted">
              {t('notifications:emptyFiltered')}
            </p>
          </div>
        ) : null}

        {!loading &&
          !error &&
          groups.map((group) => (
            <section key={group.key} className="mb-2">
              <h3 className="px-2 pb-1 pt-2 text-xs font-semibold uppercase tracking-[0.14em] text-map-muted">
                {t(`notifications:${GROUP_KEYS[group.key]}`)}
              </h3>
              <div className="space-y-1">
                {group.items.map((notification) => (
                  <NotificationItem
                    key={notification.id}
                    notification={notification}
                    onSelect={handleSelect}
                  />
                ))}
              </div>
            </section>
          ))}
      </div>

      <div className="border-t border-map-border/70 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <a
            href="/settings/notifications"
            onClick={(event) => {
              event.preventDefault()
              onClose()
              navigate('/settings/notifications')
            }}
            className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4 hover:decoration-mercedes-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Settings aria-hidden="true" size={15} />
            {t('notifications:openSettings')}
          </a>
          <span className="inline-flex items-center gap-1 text-xs text-map-muted">
            <Clock aria-hidden="true" size={13} />
            {t('notifications:retentionNotice')}
          </span>
        </div>
      </div>
    </div>
  )
}
