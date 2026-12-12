export type AppVersionRow = {
  id: string
  version: string
  notes_es: string | null
  notes_en: string | null
  changelog_md: string | null
  changelog_md_en: string | null
  released_at: string
}

export type SeenVersion = {
  version_id: string
  seen_at: string
}

export type VersionSettings = {
  currentVersion: string | null
  minSupportedVersion: string | null
}

export const VERSIONS_QUERY_KEY = 'app-versions'
export const VERSION_SETTINGS_QUERY_KEY = 'app-version-settings'
export const VERSION_SEEN_QUERY_KEY = 'user-version-seen'

export function versionChangelog(
  version: AppVersionRow,
  locale: string,
): string {
  const localized =
    locale === 'en' ? version.changelog_md_en : version.changelog_md
  const fallback = locale === 'en' ? version.notes_en : version.notes_es
  return localized?.trim() || fallback?.trim() || ''
}
