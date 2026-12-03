type FormFieldProps = {
  id: string
  label: string
  type?: 'text' | 'email'
  value: string
  onChange: (value: string) => void
  autoComplete?: string
  placeholder?: string
  error?: string
  hint?: string
  disabled?: boolean
  inputMode?: 'text' | 'email' | 'numeric'
  maxLength?: number
}

export function FormField({
  id,
  label,
  type = 'text',
  value,
  onChange,
  autoComplete,
  placeholder,
  error,
  hint,
  disabled = false,
  inputMode,
  maxLength,
}: FormFieldProps) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined

  return (
    <div>
      <label htmlFor={id} className="block text-body font-medium text-map-text">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        disabled={disabled}
        inputMode={inputMode}
        maxLength={maxLength}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className="mt-2 min-h-12 w-full rounded-lg border border-map-border bg-map-primary-strong px-4 py-3 text-base text-map-text placeholder:text-map-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-2 text-base leading-snug text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-2 text-base leading-snug text-map-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
