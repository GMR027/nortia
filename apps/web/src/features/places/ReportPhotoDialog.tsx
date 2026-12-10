import { useState, type FormEvent } from 'react'
import { Flag, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import { reportPhoto } from './api'
import { PlaceError } from './errors'
import { reportSchema } from './schemas'
import type { ReportReason } from './types'

const reasons: Array<{ value: ReportReason; key: string }> = [
  { value: 'nudity', key: 'detail.reasonNudity' },
  { value: 'violence', key: 'detail.reasonViolence' },
  { value: 'spam', key: 'detail.reasonSpam' },
  { value: 'other', key: 'detail.reasonOther' },
]

export function ReportPhotoDialog({
  photoId,
  onClose,
}: {
  photoId: string
  onClose: () => void
}) {
  const { t } = useTranslation('places')
  const { user } = useAuth()
  const [reason, setReason] = useState<ReportReason>('nudity')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!user) return

    const parsed = reportSchema.safeParse({ reason, details })
    if (!parsed.success) {
      setError('validation.detailsTooLong')
      return
    }

    setBusy(true)
    setError(null)

    try {
      await reportPhoto(photoId, user.id, reason, details)
      setSent(true)
    } catch (reportError) {
      if (reportError instanceof PlaceError && reportError.code === 'reportDuplicate') {
        setError('detail.reportDuplicate')
      } else {
        setError('detail.reportError')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-map-ink/80 px-5 py-10">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-photo-title"
        className="w-full max-w-md rounded-2xl border border-map-border bg-map-elevated p-6 text-map-text shadow-panel"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2">
            <Flag aria-hidden="true" size={20} className="text-mercedes-accent" />
            <h2 id="report-photo-title" className="text-title font-semibold leading-tight">
              {t('detail.reportTitle')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={t('detail.close')}
            className="grid size-10 shrink-0 place-items-center rounded-lg border border-map-border text-map-muted hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60"
          >
            <X aria-hidden="true" size={19} />
          </button>
        </div>

        {sent ? (
          <div className="mt-5">
            <p className="rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-base leading-snug text-success">
              {t('detail.reportSent')}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 min-h-12 w-full rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {t('detail.close')}
            </button>
          </div>
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)} className="mt-4">
            <p className="text-body leading-relaxed text-map-muted">
              {t('detail.reportIntro')}
            </p>

            {error ? (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-base leading-snug text-danger"
              >
                {t(error) === error ? t('detail.reportError') : t(error)}
              </p>
            ) : null}

            <fieldset className="mt-4">
              <legend className="text-base font-semibold text-map-text">
                {t('detail.reportReason')}
              </legend>
              <div className="mt-2 grid gap-1">
                {reasons.map((item) => (
                  <label
                    key={item.value}
                    className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-lg border border-map-border px-3 hover:bg-map-surface"
                  >
                    <span className="text-base text-map-text">{t(item.key)}</span>
                    <input
                      type="radio"
                      name="report-reason"
                      value={item.value}
                      checked={reason === item.value}
                      onChange={() => setReason(item.value)}
                      className="size-5 accent-mercedes-accent"
                    />
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="mt-4 block text-base font-semibold text-map-text">
              {t('detail.reportDetails')}
              <textarea
                value={details}
                onChange={(event) => setDetails(event.target.value)}
                maxLength={500}
                rows={3}
                className="mt-2 w-full rounded-lg border border-map-border bg-map-primary px-4 py-3 text-base text-map-text placeholder:text-map-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </label>

            <button
              type="submit"
              disabled={busy}
              className="mt-4 min-h-12 w-full rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60"
            >
              {busy ? t('detail.reportSending') : t('detail.reportSubmit')}
            </button>
            <p className="mt-2 text-center text-sm leading-snug text-map-muted">
              {t('detail.reportPublicNote')}
            </p>
          </form>
        )}
      </section>
    </div>
  )
}
