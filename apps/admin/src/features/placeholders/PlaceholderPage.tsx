import { useTranslation } from 'react-i18next'
import type { LucideIcon } from 'lucide-react'
import { Card, CardContent } from '../../components/ui/card'

export function PlaceholderPage({
  titleKey,
  subtitleKey,
  emptyTitleKey,
  emptyBodyKey,
  icon: Icon,
}: {
  titleKey: string
  subtitleKey: string
  emptyTitleKey: string
  emptyBodyKey: string
  icon: LucideIcon
}) {
  const { t } = useTranslation('admin')

  return (
    <div className="mx-auto w-full max-w-5xl">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
          {t('eyebrow')}
        </p>
        <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
          {t(titleKey)}
        </h1>
        <p className="mt-2 text-base text-map-muted">{t(subtitleKey)}</p>
      </header>

      <Card className="mt-6">
        <CardContent className="grid min-h-64 place-items-center text-center">
          <div>
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-map-primary text-mercedes-accent">
              <Icon aria-hidden="true" size={28} />
            </span>
            <h2 className="mt-4 text-body font-semibold">
              {t(emptyTitleKey)}
            </h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-map-muted">
              {t(emptyBodyKey)}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
