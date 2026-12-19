import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { LoaderCircle, Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import {
  GeocodeError,
  searchPlaces,
  type GeocodeErrorCode,
  type GeocodeResult,
} from '../routing/nominatim'
import { useMap } from './MapContext'

const MIN_QUERY_LENGTH = 3
const DEBOUNCE_MS = 500

type MapSearchProps = {
  onSelect: (result: GeocodeResult) => void
}

/**
 * Barra de búsqueda del panel principal.
 * Busca direcciones o lugares con Nominatim y avisa al mapa cuál se eligió.
 */
export function MapSearch({ onSelect }: MapSearchProps) {
  const { t } = useTranslation('map')
  const { t: tRouting } = useTranslation('routing')
  const { locale } = useLocale()
  const { map } = useMap()
  const listId = 'map-search-results'
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null)
  const [results, setResults] = useState<GeocodeResult[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<GeocodeErrorCode | null>(null)
  const [highlighted, setHighlighted] = useState(-1)

  useEffect(() => {
    const text = query.trim()
    setHighlighted(-1)

    if (selectedLabel !== null && text === selectedLabel) {
      setResults([])
      setOpen(false)
      setLoading(false)
      setError(null)
      return
    }

    if (text.length < MIN_QUERY_LENGTH) {
      setResults([])
      setOpen(false)
      setLoading(false)
      setError(null)
      return
    }

    const controller = new AbortController()
    setLoading(false)
    setError(null)

    const timer = window.setTimeout(() => {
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
    }, DEBOUNCE_MS)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [locale, map, query, selectedLabel])

  useEffect(() => {
    if (!open) return

    const onPointerDown = (event: PointerEvent) => {
      if (containerRef.current?.contains(event.target as Node)) return
      setOpen(false)
      setHighlighted(-1)
    }

    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const choose = (result: GeocodeResult) => {
    setSelectedLabel(result.label)
    setQuery(result.label)
    setResults([])
    setOpen(false)
    setLoading(false)
    setHighlighted(-1)
    onSelect(result)
  }

  const clear = () => {
    setQuery('')
    setSelectedLabel(null)
    setResults([])
    setOpen(false)
    setLoading(false)
    setError(null)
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
      if (open && results.length > 0) {
        event.preventDefault()
        choose(results[highlighted >= 0 ? highlighted : 0])
      }
      return
    }

    if (event.key === 'Escape') {
      setOpen(false)
      setHighlighted(-1)
    }
  }

  const trimmed = query.trim()
  const showHint =
    !open && trimmed.length > 0 && trimmed.length < MIN_QUERY_LENGTH

  return (
    <div ref={containerRef} className="relative">
      <div className="flex min-h-12 items-center gap-2 rounded-xl border border-map-border bg-map-primary px-3 transition-colors focus-within:border-mercedes-blue-gray">
        {loading ? (
          <LoaderCircle
            aria-hidden="true"
            size={18}
            className="shrink-0 animate-spin text-map-muted"
          />
        ) : (
          <Search
            aria-hidden="true"
            size={18}
            className="shrink-0 text-map-muted"
          />
        )}

        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-busy={loading || undefined}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            highlighted >= 0 ? `${listId}-${highlighted}` : undefined
          }
          aria-label={t('searchAria')}
          value={query}
          placeholder={t('searchPlaceholder')}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => {
            setSelectedLabel(null)
            setQuery(event.target.value)
          }}
          onFocus={() => {
            if (
              results.length > 0 &&
              !(selectedLabel !== null && trimmed === selectedLabel)
            ) {
              setOpen(true)
            }
          }}
          onKeyDown={onKeyDown}
          className="min-w-0 flex-1 bg-transparent py-2 text-base text-map-text outline-none placeholder:text-map-muted/70"
        />

        {query ? (
          <button
            type="button"
            onClick={clear}
            aria-label={tRouting('clearSearch')}
            className="grid size-9 shrink-0 place-items-center rounded-md text-map-muted transition-colors hover:text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <X aria-hidden="true" size={18} />
          </button>
        ) : null}
      </div>

      {showHint ? (
        <p className="mt-1 text-sm leading-snug text-map-muted">
          {tRouting('searchHint')}
        </p>
      ) : null}

      {open ? (
        <div className="absolute inset-x-0 top-full z-40 mt-1 overflow-hidden rounded-xl border border-map-border bg-map-elevated shadow-panel">
          {loading && results.length === 0 ? (
            <p className="px-3 py-3 text-base text-map-muted">
              {tRouting('searching')}
            </p>
          ) : error ? (
            <p className="px-3 py-3 text-base leading-snug text-map-muted">
              {error === 'rateLimited'
                ? tRouting('searchRateLimited')
                : tRouting('searchError')}
            </p>
          ) : results.length === 0 ? (
            <p className="px-3 py-3 text-base leading-snug text-map-muted">
              {tRouting('searchNoResults')}
            </p>
          ) : (
            <ul
              id={listId}
              role="listbox"
              aria-label={tRouting('resultsAria')}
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
