import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { MapColorProfilesSection } from '../settings/MapColorProfilesSection'
import { useMapPreferences } from './MapPreferencesContext'

/**
 * Selector compacto de estilo para el panel del mapa: estilos integrados y
 * perfiles de color guardados. Se aplica al instante.
 */
export function MapStyleQuickSwitch() {
  const { t } = useTranslation(['map', 'settings', 'common'])
  const {
    mapStyle,
    colorProfiles,
    activeColorProfileId,
    updatePreferences,
  } = useMapPreferences()
  const [manageOpen, setManageOpen] = useState(false)

  const value = activeColorProfileId
    ? `profile:${activeColorProfileId}`
    : `builtin:${mapStyle}`

  const onChange = (next: string) => {
    if (next.startsWith('profile:')) {
      void updatePreferences({ activeColorProfileId: next.slice(8) })
      return
    }
    const style = next.slice(8)
    void updatePreferences({
      mapStyle: style as typeof mapStyle,
      activeColorProfileId: null,
    })
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-map-muted">
        <label className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <span>{t('map:styleLabel')}</span>
          <select
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="min-h-10 min-w-0 flex-1 rounded-lg border border-map-border bg-map-primary px-2 text-sm font-medium text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:flex-none"
          >
            <optgroup label={t('map:styleBuiltinGroup')}>
              <option value="builtin:auto">{t('map:styleAuto')}</option>
              <option value="builtin:mercedes">{t('map:styleMercedes')}</option>
              <option value="builtin:dark">{t('map:styleDark')}</option>
              <option value="builtin:satellite">{t('map:styleSatellite')}</option>
            </optgroup>
            {colorProfiles.length > 0 ? (
              <optgroup label={t('map:styleProfilesGroup')}>
                {colorProfiles.map((profile) => (
                  <option key={profile.id} value={`profile:${profile.id}`}>
                    {profile.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
        </label>
        <button
          type="button"
          onClick={() => setManageOpen(true)}
          className="min-h-10 rounded-lg border border-map-border bg-map-primary px-3 text-xs font-semibold text-map-text hover:border-mercedes-blue-gray hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {t('map:styleManageProfiles')}
        </button>
      </div>

      {manageOpen && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="pointer-events-auto fixed inset-0 z-[90] grid place-items-center bg-map-ink/80 p-3 sm:p-6"
              role="dialog"
              aria-modal="true"
              aria-label={t('settings:mapColorProfilesTitle')}
              onClick={(event) => {
                if (event.target === event.currentTarget) setManageOpen(false)
              }}
            >
              <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-map-surface p-2 shadow-panel">
                <div className="flex justify-end p-2 pb-0">
                  <button
                    type="button"
                    onClick={() => setManageOpen(false)}
                    className="min-h-10 rounded-lg border border-map-border px-3 text-sm font-semibold text-map-text hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    {t('common:close')}
                  </button>
                </div>
                <MapColorProfilesSection />
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
