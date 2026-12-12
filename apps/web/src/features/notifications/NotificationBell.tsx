import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { useNotifications } from './NotificationsContext'
import { NotificationPanel } from './NotificationPanel'

export function NotificationBell() {
  const { t } = useTranslation('notifications')
  const { user } = useAuth()
  const { unread } = useNotifications()
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const location = useLocation()

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!open) return

    const handlePointerDown = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  if (!user) return null

  const badge = unread > 99 ? '99+' : String(unread)
  const label =
    unread > 0
      ? t('bellUnread', { count: unread })
      : t('bell')

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="notification-panel"
        className="relative inline-flex size-12 items-center justify-center rounded-lg border border-map-border bg-map-primary text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <Bell aria-hidden="true" size={20} />
        {unread > 0 ? (
          <span
            aria-hidden="true"
            className="absolute -right-1.5 -top-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-mercedes-accent px-1 text-[0.7rem] font-bold leading-5 text-accent-contrast"
          >
            {badge}
          </span>
        ) : null}
      </button>

      <span className="sr-only" aria-live="polite">
        {unread > 0 ? t('bellUnread', { count: unread }) : ''}
      </span>

      {open ? (
        <NotificationPanel
          panelRef={panelRef}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  )
}
