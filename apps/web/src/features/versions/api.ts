import { supabase } from '../../lib/supabase'
import type {
  AppVersionRow,
  SeenVersion,
  VersionSettings,
} from './types'

const VERSION_COLUMNS =
  'id,version,notes_es,notes_en,changelog_md,changelog_md_en,released_at'

export async function fetchStableVersions(): Promise<AppVersionRow[]> {
  const { data, error } = await supabase
    .from('app_versions')
    .select(VERSION_COLUMNS)
    .eq('is_stable', true)
    .order('released_at', { ascending: false })
    .limit(20)

  if (error) throw error
  return (data ?? []) as AppVersionRow[]
}

export async function fetchSeenVersions(
  userId: string,
): Promise<SeenVersion[]> {
  const { data, error } = await supabase
    .from('user_version_seen')
    .select('version_id,seen_at')
    .eq('user_id', userId)
    .order('seen_at', { ascending: false })

  if (error) throw error
  return (data ?? []) as SeenVersion[]
}

export async function markVersionSeen(
  userId: string,
  versionId: string,
): Promise<SeenVersion> {
  const seenAt = new Date().toISOString()
  const { error } = await supabase
    .from('user_version_seen')
    .upsert(
      {
        user_id: userId,
        version_id: versionId,
        seen_at: seenAt,
      },
      { onConflict: 'user_id,version_id' },
    )

  if (error) throw error
  return { version_id: versionId, seen_at: seenAt }
}

function settingValue(value: unknown): string | null {
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  return null
}

export async function fetchVersionSettings(): Promise<VersionSettings> {
  const { data, error } = await supabase
    .from('global_settings')
    .select('key,value')
    .in('key', ['current_version', 'min_supported_version'])

  if (error) throw error

  const values = new Map(
    (data ?? []).map((row) => [row.key, settingValue(row.value)]),
  )

  return {
    currentVersion: values.get('current_version') ?? null,
    minSupportedVersion: values.get('min_supported_version') ?? null,
  }
}
