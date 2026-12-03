import { useTranslation } from 'react-i18next'

export function FullPageLoading() {
  const { t } = useTranslation('common')

  return (
    <main className="grid min-h-dvh place-items-center bg-map-primary px-5 text-map-muted">
      <p className="text-body" role="status">
        {t('loading')}
      </p>
    </main>
  )
}
