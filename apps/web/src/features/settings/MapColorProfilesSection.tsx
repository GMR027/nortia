import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMapPreferences } from '../map/MapPreferencesContext'
import {
  MAP_COLOR_GROUPS,
  MAP_COLOR_PROFILE_BASES,
  MAP_COLOR_PROFILES_MAX,
  createEmptyMapColorProfile,
  defaultColorFor,
  effectiveProfileColor,
  normalizeMapColorProfile,
  normalizeHexColor,
  routeColorForProfile,
  type MapColorProfile,
} from '../map/mapStyleProfiles'

function ProfilePreview({ profile }: { profile: MapColorProfile }) {
  const color = (token: string) => effectiveProfileColor(profile, token)
  const route = routeColorForProfile(profile) ?? '#1D4ED8'
  const halo = color('labelHalo')
  return (
    <div
      aria-hidden="true"
      className="relative h-24 overflow-hidden rounded-xl border border-map-border"
      style={{ background: color('background') }}
    >
      <div
        className="absolute -bottom-6 -right-6 -top-6 w-[42%] rounded-[2rem]"
        style={{ background: color('water') }}
      />
      <div
        className="absolute left-[6%] top-[10%] h-[30%] w-[24%] rounded-md"
        style={{ background: color('park') }}
      />
      <div
        className="absolute bottom-[8%] left-[4%] h-[42%] w-[44%] rounded-md"
        style={{ background: color('residential') }}
      />
      {[0, 1, 2, 3].map((index) => (
        <div
          key={index}
          className="absolute bottom-[16%] h-[24%] w-[7%] rounded-sm"
          style={{
            background: color('building'),
            left: `${8 + index * 9}%`,
          }}
        />
      ))}
      <div
        className="absolute left-0 right-0 top-[32%] h-[7%] origin-left -rotate-6"
        style={{ background: color('roadMajorCasing') }}
      >
        <div
          className="absolute inset-y-[22%] left-0 right-0"
          style={{ background: color('roadMajor') }}
        />
      </div>
      <div
        className="absolute bottom-[22%] left-0 right-0 h-[3%] origin-left -rotate-4"
        style={{ background: color('roadMinor') }}
      />
      <div
        className="absolute bottom-[14%] left-[20%] h-[58%] w-[4%] origin-bottom rotate-[35deg] rounded-full"
        style={{ background: route }}
      />
      <span
        className="absolute bottom-[12%] left-[42%] text-[11px] font-bold"
        style={{
          color: color('labelPlace'),
          textShadow: `0 0 4px ${halo}, 0 0 2px ${halo}`,
        }}
      >
        Nortia
      </span>
    </div>
  )
}

export function MapColorProfilesSection() {
  const { t } = useTranslation(['settings', 'common'])
  const {
    colorProfiles,
    activeColorProfileId,
    updatePreferences,
  } = useMapPreferences()
  const [draft, setDraft] = useState<MapColorProfile | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const startNew = () => {
    if (colorProfiles.length >= MAP_COLOR_PROFILES_MAX) {
      setError(t('settings:mapColorProfilesLimit'))
      return
    }
    setDraft(
      createEmptyMapColorProfile(
        t('settings:mapColorProfileDefaultName'),
        'mercedes',
      ),
    )
    setIsNew(true)
    setError(null)
    setNotice(null)
  }

  const startEdit = (profile: MapColorProfile) => {
    setDraft({ ...profile, tokens: { ...profile.tokens } })
    setIsNew(false)
    setError(null)
    setNotice(null)
  }

  const applyProfile = async (profile: MapColorProfile) => {
    setError(null)
    const ok = await updatePreferences({ activeColorProfileId: profile.id })
    if (ok) setNotice(t('settings:mapColorProfileApplied', { name: profile.name }))
    else setError(t('settings:mapPreferencesError'))
  }

  const duplicateProfile = async (profile: MapColorProfile) => {
    if (colorProfiles.length >= MAP_COLOR_PROFILES_MAX) {
      setError(t('settings:mapColorProfilesLimit'))
      return
    }
    setError(null)
    const copy = createEmptyMapColorProfile(
      t('settings:mapColorCopyName', { name: profile.name }).slice(0, 60),
      profile.baseStyle,
    )
    copy.tokens = { ...profile.tokens }
    const ok = await updatePreferences({
      colorProfiles: [...colorProfiles, copy],
    })
    if (!ok) setError(t('settings:mapPreferencesError'))
  }

  const deleteProfile = async (profile: MapColorProfile) => {
    if (
      typeof window !== 'undefined' &&
      !window.confirm(t('settings:mapColorDeleteConfirm', { name: profile.name }))
    ) {
      return
    }
    setError(null)
    const nextProfiles = colorProfiles.filter((item) => item.id !== profile.id)
    const nextActive =
      activeColorProfileId === profile.id ? null : activeColorProfileId
    const ok = await updatePreferences({
      colorProfiles: nextProfiles,
      activeColorProfileId: nextActive,
    })
    if (ok) setNotice(t('settings:mapColorProfileDeleted'))
    else setError(t('settings:mapPreferencesError'))
  }

  const saveDraft = async (applyAfter: boolean) => {
    if (!draft) return
    const normalized = normalizeMapColorProfile({
      ...draft,
      updatedAt: new Date().toISOString(),
    })
    if (!normalized) {
      setError(t('settings:mapColorProfileNameRequired'))
      return
    }
    const exists = colorProfiles.some((profile) => profile.id === normalized.id)
    const nextProfiles = exists
      ? colorProfiles.map((profile) =>
          profile.id === normalized.id ? normalized : profile,
        )
      : colorProfiles.length >= MAP_COLOR_PROFILES_MAX
        ? null
        : [...colorProfiles, normalized]
    if (!nextProfiles) {
      setError(t('settings:mapColorProfilesLimit'))
      return
    }
    setError(null)
    const ok = await updatePreferences({
      colorProfiles: nextProfiles,
      ...(applyAfter ? { activeColorProfileId: normalized.id } : {}),
    })
    if (!ok) {
      setError(t('settings:mapPreferencesError'))
      return
    }
    setNotice(t('settings:mapColorProfileSaved'))
    setDraft(null)
    setIsNew(false)
  }

  const resetToken = (tokenId: string) => {
    if (!draft) return
    const tokens = { ...draft.tokens }
    delete tokens[tokenId]
    setDraft({ ...draft, tokens })
  }

  return (
    <section className="rounded-2xl border border-map-border bg-map-elevated p-5 shadow-panel sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-title font-semibold leading-tight">
            {t('settings:mapColorProfilesTitle')}
          </h2>
          <p className="mt-2 text-body leading-relaxed text-map-muted">
            {t('settings:mapColorProfilesBody')}
          </p>
        </div>
        <span className="rounded-lg border border-map-border px-2 py-1 text-xs font-semibold text-map-muted">
          {colorProfiles.length}/{MAP_COLOR_PROFILES_MAX}
        </span>
      </div>

      {error ? (
        <p role="alert" className="mt-4 rounded-xl border border-danger/50 bg-danger/10 px-4 py-3 text-base text-danger">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="mt-4 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-base text-success">
          {notice}
        </p>
      ) : null}

      {draft ? (
        <div className="mt-5 grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-body font-semibold text-map-text">
              {t(isNew ? 'settings:mapColorNewProfile' : 'settings:mapColorEditProfile')}
            </h3>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="min-h-10 rounded-lg border border-map-border px-3 text-sm font-semibold text-map-text hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {t('common:cancel')}
            </button>
          </div>

          <ProfilePreview profile={draft} />

          <label className="grid gap-2 text-sm font-semibold text-map-text">
            {t('settings:mapColorProfileName')}
            <input
              type="text"
              maxLength={60}
              value={draft.name}
              onChange={(event) =>
                setDraft({ ...draft, name: event.target.value.slice(0, 60) })
              }
              className="min-h-12 rounded-lg border border-map-border bg-map-primary px-3 text-base font-normal text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            />
          </label>

          <div>
            <p className="text-sm font-semibold text-map-text">
              {t('settings:mapColorBaseStyle')}
            </p>
            <p className="mt-1 text-sm text-map-muted">
              {t('settings:mapColorBaseStyleBody')}
            </p>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t('settings:mapColorBaseStyle')}>
              {MAP_COLOR_PROFILE_BASES.map((base) => (
                <button
                  key={base}
                  type="button"
                  aria-pressed={draft.baseStyle === base}
                  onClick={() => setDraft({ ...draft, baseStyle: base })}
                  className={`min-h-10 rounded-lg border px-3 text-sm font-semibold transition-colors ${
                    draft.baseStyle === base
                      ? 'border-mercedes-accent bg-mercedes-accent text-accent-contrast'
                      : 'border-map-border bg-map-primary text-map-text hover:border-mercedes-blue-gray'
                  }`}
                >
                  {t(base === 'dark' ? 'settings:mapStyleDark' : 'settings:mapStyleMercedes')}
                </button>
              ))}
            </div>
          </div>

          {MAP_COLOR_GROUPS.map((group) => (
            <div key={group.titleKey}>
              <h4 className="text-sm font-semibold text-mercedes-accent">
                {t(`settings:${group.titleKey}`, { defaultValue: group.title })}
              </h4>
              <div className="mt-2 grid gap-2">
                {group.tokens.map((token) => {
                  const defaultValue = defaultColorFor(draft.baseStyle, token.id)
                  const override = normalizeHexColor(draft.tokens[token.id])
                  const effective = effectiveProfileColor(draft, token.id)
                  const colorValue = effective || '#1D4ED8'
                  return (
                    <div
                      key={token.id}
                      className="flex items-center gap-3 rounded-xl border border-map-border bg-map-primary px-3 py-2"
                    >
                      <label className="flex min-w-0 flex-1 items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="size-8 shrink-0 rounded-lg border border-map-border"
                          style={{ background: colorValue }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-map-text">
                            {t(`settings:${token.labelKey}`, { defaultValue: token.label })}
                          </span>
                          <span className="block text-xs text-map-muted">
                            {token.id === 'route' && !override
                              ? t('settings:mapColorAutoPerMode')
                              : colorValue}
                          </span>
                        </span>
                        <input
                          type="color"
                          aria-label={t(`settings:${token.labelKey}`, { defaultValue: token.label })}
                          value={colorValue}
                          onChange={(event) => {
                            const next = normalizeHexColor(event.target.value)
                            if (!next) return
                            setDraft({
                              ...draft,
                              tokens: { ...draft.tokens, [token.id]: next },
                            })
                          }}
                          className="size-9 shrink-0 cursor-pointer rounded-lg border border-map-border bg-transparent"
                        />
                      </label>
                      {override ? (
                        <button
                          type="button"
                          onClick={() => resetToken(token.id)}
                          className="min-h-9 shrink-0 rounded-lg border border-map-border px-2 text-xs font-semibold text-map-text hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                        >
                          {t('settings:mapColorReset')}
                        </button>
                      ) : token.id === 'route' ? (
                        <button
                          type="button"
                          onClick={() => {
                            const next = normalizeHexColor(
                              defaultColorFor(draft.baseStyle, token.id) || '#1D4ED8',
                            )
                            if (!next) return
                            setDraft({
                              ...draft,
                              tokens: { ...draft.tokens, [token.id]: next },
                            })
                          }}
                          className="min-h-9 shrink-0 rounded-lg border border-map-border px-2 text-xs font-semibold text-map-text hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                        >
                          {t('settings:mapColorCustomizeRoute')}
                        </button>
                      ) : (
                        <span className="hidden w-16 shrink-0 text-right text-xs text-map-muted sm:block">
                          {defaultValue}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void saveDraft(false)}
              className="min-h-12 rounded-lg border border-map-border px-4 text-sm font-semibold text-map-text hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {t('settings:mapColorSave')}
            </button>
            <button
              type="button"
              onClick={() => void saveDraft(true)}
              className="min-h-12 rounded-lg bg-mercedes-accent px-4 text-sm font-semibold text-accent-contrast hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {t('settings:mapColorSaveAndApply')}
            </button>
          </div>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={startNew}
            disabled={colorProfiles.length >= MAP_COLOR_PROFILES_MAX}
            className="mt-4 min-h-12 rounded-lg bg-mercedes-accent px-4 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
          >
            {t('settings:mapColorNewProfile')}
          </button>
          {colorProfiles.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-map-border px-4 py-4 text-base text-map-muted">
              {t('settings:mapColorProfilesEmpty')}
            </p>
          ) : (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {colorProfiles.map((profile) => {
                const active = activeColorProfileId === profile.id
                return (
                  <article
                    key={profile.id}
                    className={`rounded-xl border p-3 ${
                      active
                        ? 'border-mercedes-accent bg-map-primary-strong'
                        : 'border-map-border bg-map-primary'
                    }`}
                  >
                    <ProfilePreview profile={profile} />
                    <div className="mt-3 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-base font-semibold text-map-text">
                          {profile.name}
                        </p>
                        <p className="text-xs text-map-muted">
                          {t(profile.baseStyle === 'dark' ? 'settings:mapStyleDark' : 'settings:mapStyleMercedes')}
                        </p>
                      </div>
                      {active ? (
                        <span className="rounded-full bg-mercedes-accent px-2 py-0.5 text-xs font-bold text-accent-contrast">
                          {t('settings:mapColorActive')}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={active}
                        onClick={() => void applyProfile(profile)}
                        className="min-h-10 rounded-lg bg-mercedes-accent px-3 text-sm font-semibold text-accent-contrast hover:bg-mercedes-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {t(active ? 'settings:mapColorApplied' : 'settings:mapColorApply')}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(profile)}
                        className="min-h-10 rounded-lg border border-map-border px-3 text-sm font-semibold text-map-text hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                      >
                        {t('settings:mapColorEdit')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void duplicateProfile(profile)}
                        className="min-h-10 rounded-lg border border-map-border px-3 text-sm font-semibold text-map-text hover:bg-map-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                      >
                        {t('settings:mapColorDuplicate')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteProfile(profile)}
                        className="min-h-10 rounded-lg border border-danger/50 px-3 text-sm font-semibold text-danger hover:bg-danger/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                      >
                        {t('common:delete')}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </>
      )}
    </section>
  )
}
