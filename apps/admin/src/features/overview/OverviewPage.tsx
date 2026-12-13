import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import {
  Image,
  MapPin,
  LifeBuoy,
  RefreshCw,
  Route,
  UserCheck,
  Users,
} from 'lucide-react'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import { supabase } from '../../lib/supabase'
import type { AdminOverview } from '../../lib/types'

const METRICS = [
  { key: 'total_users', label: 'overview.totalUsers', icon: Users },
  { key: 'active_7d', label: 'overview.active7d', icon: UserCheck },
  { key: 'places', label: 'overview.places', icon: MapPin },
  { key: 'photos', label: 'overview.photos', icon: Image },
  { key: 'tracks', label: 'overview.tracks', icon: Route },
  { key: 'open_tickets', label: 'overview.openTickets', icon: LifeBuoy },
] as const

export function OverviewPage() {
  const { t } = useTranslation(['admin', 'common'])
  const { locale } = useLocale()
  const [metrics, setMetrics] = useState<AdminOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)

    const { data, error: rpcError } = await supabase.rpc('admin_overview')
    if (rpcError) {
      setError(true)
    } else {
      setMetrics(data as AdminOverview)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="mx-auto w-full max-w-6xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <header>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            {t('admin:eyebrow')}
          </p>
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('admin:overview.title')}
          </h1>
          <p className="mt-2 text-base text-map-muted">
            {t('admin:overview.subtitle')}
          </p>
        </header>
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
          {t('admin:overview.refresh')}
        </Button>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-5 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
        >
          {t('admin:overview.error')}
        </p>
      ) : null}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {METRICS.map((metric) => {
          const Icon = metric.icon
          return (
            <Card key={metric.key}>
              <CardContent className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-map-muted">
                    {t(`admin:${metric.label}`)}
                  </p>
                  <p className="mt-2 text-display font-semibold leading-none">
                    {loading || !metrics
                      ? '—'
                      : Number(metrics[metric.key]).toLocaleString(
                          locale === 'en' ? 'en' : 'es-MX',
                        )}
                  </p>
                </div>
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-map-primary text-mercedes-accent">
                  <Icon aria-hidden="true" size={22} />
                </span>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {loading ? (
        <p className="mt-5 text-sm text-map-muted">
          {t('admin:overview.loading')}
        </p>
      ) : null}
    </div>
  )
}
