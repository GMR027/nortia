import { useTranslation } from 'react-i18next'
import { BrandLogo } from './BrandLogo'

export function FullPageLoading() {
  const { t } = useTranslation('common')

  return (
    <main className="grid min-h-dvh place-items-center bg-map-primary px-5 text-map-muted">
      <div className="flex flex-col items-center gap-4">
        <BrandLogo size={72} showName={false} />
        <p className="text-body" role="status">
          {t('loading')}
        </p>
      </div>
    </main>
  )
}
