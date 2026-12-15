import type { ReactNode } from 'react'
import { BrandLogo } from '../../components/BrandLogo'

export const primaryButtonClass =
  'min-h-12 rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

export const secondaryButtonClass =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-map-border bg-map-primary px-5 text-base font-semibold text-map-text transition-colors hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60'

export function SettingsHeader({
  title,
  subtitle,
  eyebrow = 'Nortia',
}: {
  title: string
  subtitle?: string
  eyebrow?: string
}) {
  return (
    <header>
      {eyebrow === 'Nortia' ? (
        <BrandLogo size={30} />
      ) : (
        <p className="text-base font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
          {eyebrow}
        </p>
      )}
      <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
        {title}
      </h1>
      {subtitle ? (
        <p className="mt-2 text-body leading-relaxed text-map-muted">
          {subtitle}
        </p>
      ) : null}
    </header>
  )
}

export function SettingsSection({
  id,
  title,
  description,
  children,
}: {
  id?: string
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section
      id={id}
      className="scroll-mt-6 rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6"
    >
      <h2 className="text-title font-semibold leading-tight">{title}</h2>
      {description ? (
        <p className="mt-2 text-body leading-relaxed text-map-muted">
          {description}
        </p>
      ) : null}
      <div className="mt-5">{children}</div>
    </section>
  )
}

export function SettingsToggle({
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: {
  label: string
  description: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}) {
  return (
    <label className="flex min-h-12 cursor-pointer items-start justify-between gap-4 py-1">
      <span>
        <span className="block text-body font-semibold text-map-text">
          {label}
        </span>
        <span className="mt-1 block text-base leading-snug text-map-muted">
          {description}
        </span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 size-6 shrink-0 accent-mercedes-accent"
      />
    </label>
  )
}

export function SettingsNotice({
  tone = 'success',
  children,
}: {
  tone?: 'success' | 'error'
  children: ReactNode
}) {
  const classes =
    tone === 'error'
      ? 'border-danger/40 bg-danger/10 text-danger'
      : 'border-success/40 bg-success/10 text-success'

  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-xl border px-4 py-3 text-base leading-snug ${classes}`}
    >
      {children}
    </p>
  )
}
