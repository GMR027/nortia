import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { LoaderCircle, Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { useMap } from '../map/MapContext'
import {
  GeocodeError,
  searchPlaces,
  type GeocodeErrorCode,
  type GeocodeResult,
} from './nominatim'
import type { PlannerStop } from './types'

type PlaceAutocompleteProps = {
  id: string
  label: string
  placeholder: string
  query: string
  value: PlannerStop | null
  onQueryChange: (query: string) => void
  onSelect: (point: PlannerStop) => void
  autoFocus?: boolean
  busy?: boolean
  busyLabel?: string
}

export function PlaceAutocomplete({
  id,
  label,
  placeholder,
  query,
  value,
  onQueryChange,
  onSelect,
  autoFocus = false,
  busy = false,
  busyLabel,
}: PlaceAutocompleteProps) {
  const { t } = useTranslation('routing')
  const { locale } = useLocale()
  const { map } = useMap()
  const listId = `${id}-results`
  const inputRef = useRef<HTMLInputElement>(null)
  const [results, setResults] = useState<GeocodeResult[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<GeocodeErrorCode | null>(null)
  const [highlighted, setHighlighted] = useState(-1)

  useEffect(() => {
    const text = query.trim()
    setHighlighted(-1)

    if (busy) {
      setResults([])
      setOpen(false)
      setLoading(false)
      setError(null)
      return
    }

    if (value && text === value.label) {
      setResults([])
      setOpen(false)
      setLoading(false)
      setError(null)
      return
    }

    if (text.length < 3) {
      setResults([])
      setOpen(false)
      setLoading(false)
      setError(null)
      return
    }

    const controller = new AbortController()
    const timer = setTimeout(() => {
      const bounds = map?.getBounds()
      const viewbox = bounds
        ? ([
            bounds.getWest(),
            bounds.getNorth(),
            bounds.getEast(),
            bounds.getSouth(),
          ] as [number, number, number, number])
        : undefined

      setLoading(true)
      setError(null)

      searchPlaces(text, {
        language: locale,
        signal: controller.signal,
        viewbox,
      })
        .then((items) => {
          if (controller.signal.aborted) return
          setResults(items)
          setOpen(true)
          setLoading(false)
        })
        .catch((problem: unknown) => {
          if (controller.signal.aborted) return
          if (problem instanceof GeocodeError && problem.code === 'cancelled') {
            return
          }

          setResults([])
          setOpen(true)
          setLoading(false)
          setError(
            problem instanceof GeocodeError ? problem.code : 'unavailable',
          )
        })
    }, 550)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [busy, locale, map, query, value])

  const choose = (result: GeocodeResult) => {
    onSelect({
      id: result.id,
      label: result.label,
      ...(result.detail ? { detail: result.detail } : {}),
      lat: result.lat,
      lng: result.lng,
    })
    setResults([])
    setOpen(false)
    setHighlighted(-1)
    inputRef.current?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (results.length === 0) return
      setOpen(true)
      setHighlighted((current) => Math.min(current + 1, results.length - 1))
      return
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlighted((current) => Math.max(current - 1, 0))
      return
    }

    if (event.key === 'Enter') {
      if (open && highlighted >= 0 && results[highlighted]) {
        event.preventDefault()
        choose(results[highlighted])
      }
      return
    }

    if (event.key === 'Escape') {
      setOpen(false)
      setHighlighted(-1)
    }
  }

  const showHint =
    !open && query.trim().length > 0 && query.trim().length < 3

  return (
    <div>
      <label
        htmlFor={id}
        className="text-base font-medium text-map-muted"
      >
        {label}
      </label>

      <div className="mt-1 flex min-h-12 items-center gap-2 rounded-lg border border-map-border bg-map-primary px-3 transition-colors focus-within:border-mercedes-blue-gray">
        {busy ? (
          <LoaderCircle
            aria-hidden="true"
            size={18}
            className="shrink-0 animate-spin text-mercedes-accent"
          />
        ) : (
          <Search aria-hidden="true" size={18} className="shrink-0 text-map-muted" />
        )}

        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-busy={busy || undefined}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            highlighted >= 0 ? `${listId}-${highlighted}` : undefined
          }
          aria-label={t('searchAria', { label })}
          value={query}
          placeholder={placeholder}
          autoFocus={autoFocus}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => onQueryChange(event.target.value)}
          onFocus={() => {
            if (results.length > 0) setOpen(true)
          }}
          onKeyDown={onKeyDown}
          className="min-w-0 flex-1 bg-transparent py-2 text-base text-map-text outline-none placeholder:text-map-muted/70"
        />

        {loading ? (
          <LoaderCircle
            aria-hidden="true"
            size={18}
            className="shrink-0 animate-spin text-map-muted"
          />
        ) : query ? (
          <button
            type="button"
            onClick={() => {
              onQueryChange('')
              setResults([])
              setOpen(false)
              inputRef.current?.focus()
            }}
            aria-label={t('clearSearch')}
            className="grid size-9 shrink-0 place-items-center rounded-md text-map-muted transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <X aria-hidden="true" size={18} />
          </button>
        ) : null}
      </div>

      {busy && busyLabel ? (
        <p role="status" className="mt-1 text-sm leading-snug text-map-muted">
          {busyLabel}
        </p>
      ) : showHint ? (
        <p className="mt-1 text-sm leading-snug text-map-muted">
          {t('searchHint')}
        </p>
      ) : null}

      {open ? (
        <div className="mt-1 overflow-hidden rounded-lg border border-map-border bg-map-elevated shadow-panel">
          {loading && results.length === 0 ? (
            <p className="px-3 py-3 text-base text-map-muted">
              {t('searching')}
            </p>
          ) : error ? (
            <p className="px-3 py-3 text-base leading-snug text-map-muted">
              {error === 'rateLimited'
                ? t('searchRateLimited')
                : t('searchError')}
            </p>
          ) : results.length === 0 ? (
            <p className="px-3 py-3 text-base leading-snug text-map-muted">
              {t('searchNoResults')}
            </p>
          ) : (
            <ul
              id={listId}
              role="listbox"
              aria-label={t('resultsAria')}
              className="max-h-64 overflow-y-auto"
            >
              {results.map((result, index) => (
                <li
                  key={`${result.id}-${index}`}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === highlighted}
                  onMouseDown={(event) => {
                    event.preventDefault()
                    choose(result)
                  }}
                  onMouseEnter={() => setHighlighted(index)}
                  className={`cursor-pointer border-b border-map-border/60 px-3 py-2 last:border-b-0 ${
                    index === highlighted ? 'bg-map-surface' : ''
                  }`}
                >
                  <span className="block text-base font-medium text-map-text">
                    {result.label}
                  </span>
                  {result.detail ? (
                    <span className="mt-0.5 block text-sm leading-snug text-map-muted">
                      {result.detail}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  )
}
