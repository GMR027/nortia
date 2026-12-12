import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, FileText } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { useLocale } from '@nortia/shared/i18n'
import { FormAlert } from '../auth/FormAlert'
import { fetchActiveLegalDocuments, fetchLegalAcceptances } from '../legal/api'
import { latestActiveByType } from '../legal/helpers'
import {
  LEGAL_ACCEPTANCES_QUERY_KEY,
  LEGAL_DOCUMENTS_QUERY_KEY,
  LEGAL_TYPES,
  legalTypeToSlug,
} from '../legal/types'
import { SettingsHeader, SettingsSection } from './SettingsUI'

function formatDate(value: string, locale: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale === 'en' ? 'en' : 'es', {
    dateStyle: 'medium',
  }).format(date)
}

export function LegalSettingsPage() {
  const { t } = useTranslation(['settings', 'legal', 'common'])
  const { locale } = useLocale()
  const { user } = useAuth()

  const documentsQuery = useQuery({
    queryKey: [LEGAL_DOCUMENTS_QUERY_KEY, 'active'],
    queryFn: fetchActiveLegalDocuments,
    staleTime: 60_000,
  })

  const acceptancesQuery = useQuery({
    queryKey: [LEGAL_ACCEPTANCES_QUERY_KEY, user?.id],
    queryFn: () => fetchLegalAcceptances(user!.id),
    enabled: Boolean(user?.id),
    staleTime: 15_000,
  })

  const documents = latestActiveByType(documentsQuery.data ?? [])
  const acceptances = new Map(
    (acceptancesQuery.data ?? []).map((acceptance) => [
      acceptance.document_id,
      acceptance.accepted_at,
    ]),
  )
  const loading = documentsQuery.isLoading || acceptancesQuery.isLoading

  return (
    <main className="text-map-text">
      <div className="mx-auto w-full max-w-3xl">
        <SettingsHeader
          title={t('settings:legalTitle')}
          subtitle={t('settings:legalSubtitle')}
        />

        <div className="mt-6 grid gap-5">
          {documentsQuery.error || acceptancesQuery.error ? (
            <FormAlert message={t('settings:legalLoadError')} />
          ) : null}

          <SettingsSection
            title={t('settings:legalDocumentsTitle')}
            description={t('settings:legalDocumentsBody')}
          >
            {loading ? (
              <p role="status" className="text-base text-map-muted">
                {t('settings:legalLoading')}
              </p>
            ) : (
              <ul className="grid gap-3">
                {LEGAL_TYPES.map((type) => {
                  const document = documents.find((item) => item.type === type)
                  const acceptedAt = document
                    ? acceptances.get(document.id)
                    : undefined

                  return (
                    <li key={type}>
                      <Link
                        to={`/legal/${legalTypeToSlug(type)}`}
                        className="flex min-h-14 items-center gap-3 rounded-xl border border-map-border bg-map-primary px-4 py-3 transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                      >
                        <FileText
                          aria-hidden="true"
                          size={20}
                          className="shrink-0 text-mercedes-accent"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-body font-semibold text-map-text">
                            {t(`legal:documents.${type}`)}
                          </span>
                          <span className="mt-0.5 block text-sm text-map-muted">
                            {document
                              ? t('settings:legalVersion', {
                                  version: document.version,
                                  date: formatDate(
                                    document.effective_at,
                                    locale,
                                  ),
                                })
                              : t('settings:legalNoDocument')}
                          </span>
                          {document ? (
                            <span
                              className={`mt-1 block text-sm font-semibold ${
                                acceptedAt ? 'text-success' : 'text-warning'
                              }`}
                            >
                              {acceptedAt
                                ? t('settings:legalAccepted', {
                                    date: formatDate(acceptedAt, locale),
                                  })
                                : t('settings:legalPending')}
                            </span>
                          ) : null}
                        </span>
                        <ChevronRight
                          aria-hidden="true"
                          size={18}
                          className="shrink-0 text-map-muted"
                        />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}

            <p className="mt-4 text-sm leading-snug text-map-muted">
              {t('settings:legalNote')}
            </p>
          </SettingsSection>
        </div>
      </div>
    </main>
  )
}
