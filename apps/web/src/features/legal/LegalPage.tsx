import { useEffect, useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ArrowLeft, FileText, LoaderCircle } from 'lucide-react'
import { useLocale } from '@nortia/shared/i18n'
import { FormAlert } from '../auth/FormAlert'
import { fetchLegalDocuments } from './api'
import { currentLegalDocument } from './helpers'
import {
  LEGAL_DOCUMENTS_QUERY_KEY,
  LEGAL_TYPES,
  legalContent,
  legalSlugToType,
  legalTitle,
  legalTypeToSlug,
  type LegalDocumentRow,
} from './types'

function formatDate(value: string, locale: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale === 'en' ? 'en' : 'es', {
    dateStyle: 'medium',
  }).format(date)
}

function versionLabel(
  document: LegalDocumentRow,
  current: LegalDocumentRow | null,
  locale: string,
): string {
  const currentLabel = current?.id === document.id ? ' · ' + (locale === 'en' ? 'Current' : 'Vigente') : ''
  return `v${document.version} · ${formatDate(document.effective_at, locale)}${currentLabel}`
}

export function LegalPage() {
  const { t } = useTranslation(['legal', 'common', 'auth'])
  const { locale } = useLocale()
  const { type: slug } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const type = legalSlugToType(slug)

  const query = useQuery({
    queryKey: [LEGAL_DOCUMENTS_QUERY_KEY, type],
    queryFn: () => fetchLegalDocuments(type!),
    enabled: Boolean(type),
    staleTime: 60_000,
  })

  const documents = useMemo(() => query.data ?? [], [query.data])
  const current = useMemo(() => currentLegalDocument(documents), [documents])
  const selectedId = searchParams.get('version')
  const selected =
    documents.find((document) => document.id === selectedId) ?? current

  useEffect(() => {
    if (!selectedId && current) {
      setSearchParams({ version: current.id }, { replace: true })
    }
  }, [current, selectedId, setSearchParams])

  if (!type) {
    return (
      <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
        <div className="mx-auto w-full max-w-3xl">
          <FormAlert message={t('notFound')} />
          <Link
            to="/map"
            className="mt-4 inline-flex min-h-11 items-center gap-2 text-map-muted underline decoration-map-muted/40 underline-offset-4 hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <ArrowLeft aria-hidden="true" size={17} />
            {t('backToMap')}
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-dvh bg-map-primary px-4 py-6 text-map-text sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        <Link
          to="/map"
          className="inline-flex min-h-11 items-center gap-2 text-base text-map-muted underline decoration-map-muted/40 underline-offset-4 transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <ArrowLeft aria-hidden="true" size={17} />
          {t('backToMap')}
        </Link>

        <header className="mt-5">
          <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            Nortia
          </p>
          <h1 className="mt-2 flex items-center gap-2 text-title font-semibold leading-tight sm:text-headline">
            <FileText aria-hidden="true" size={28} />
            {t('title')}
          </h1>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('subtitle')}
          </p>
        </header>

        <nav
          aria-label={t('documentsLabel')}
          className="mt-5 flex flex-wrap gap-2 border-b border-map-border/70 pb-3"
        >
          {LEGAL_TYPES.map((item) => {
            const active = item === type
            return (
              <Link
                key={item}
                to={`/legal/${legalTypeToSlug(item)}`}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center rounded-lg px-3 text-base font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                  active
                    ? 'bg-mercedes-accent text-accent-contrast'
                    : 'text-map-muted hover:bg-map-surface hover:text-map-text'
                }`}
              >
                {t(`documents.${item}`)}
              </Link>
            )
          })}
        </nav>

        {query.isLoading ? (
          <div className="mt-6 flex items-center gap-3 rounded-2xl border border-map-border bg-map-elevated p-5 text-map-muted">
            <LoaderCircle
              aria-hidden="true"
              size={20}
              className="animate-spin"
            />
            {t('common:loading')}
          </div>
        ) : null}

        {query.error ? (
          <div className="mt-6">
            <FormAlert message={t('loadError')} />
          </div>
        ) : null}

        {!query.isLoading && !query.error && documents.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-map-border bg-map-elevated p-6 text-center">
            <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-map-surface text-map-muted">
              <FileText aria-hidden="true" size={22} />
            </span>
            <p className="mt-3 text-base text-map-muted">{t('empty')}</p>
          </div>
        ) : null}

        {selected ? (
          <article className="mt-6 rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-title font-semibold leading-tight">
                  {legalTitle(selected, locale)}
                </h2>
                <p className="mt-1 text-sm text-map-muted">
                  {versionLabel(selected, current, locale)}
                </p>
              </div>
              <label className="grid gap-1 text-sm text-map-muted">
                <span>{t('versionLabel')}</span>
                <select
                  value={selected.id}
                  onChange={(event) =>
                    setSearchParams({ version: event.target.value })
                  }
                  className="min-h-11 rounded-lg border border-map-border bg-map-primary px-3 text-base text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  {documents.map((document) => (
                    <option key={document.id} value={document.id}>
                      {versionLabel(document, current, locale)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="prose legal-prose mt-6 max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {legalContent(selected, locale)}
              </ReactMarkdown>
            </div>
          </article>
        ) : null}
      </div>
    </main>
  )
}
