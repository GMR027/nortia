import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'

export type AndroidApkInfo = {
  version: string
  versionCode: number
  path: string
  sizeBytes: number | null
}

export const LATEST_ANDROID_APK_QUERY_KEY = 'latest-android-apk'

/** Última versión conocida: se usa mientras carga la consulta o si falla. */
export const FALLBACK_ANDROID_APK: AndroidApkInfo = {
  version: '0.7.0',
  versionCode: 7,
  path: 'android/nortia-android-0.7.0-7.apk',
  sizeBytes: null,
}

type AndroidApkRow = {
  version: string | null
  android_version_code: number | null
  android_apk_path: string | null
  android_apk_size_bytes: number | null
}

export function androidApkPublicUrl(
  path: string,
  baseUrl: string = import.meta.env.VITE_SUPABASE_URL,
): string {
  const base = (baseUrl ?? '').trim().replace(/\/+$/, '')
  const encoded = path
    .trim()
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/')
  return `${base}/storage/v1/object/public/app-releases/${encoded}`
}

export async function fetchLatestAndroidApk(): Promise<AndroidApkInfo> {
  const { data, error } = await supabase
    .from('app_versions')
    .select(
      'version,android_version_code,android_apk_path,android_apk_size_bytes',
    )
    .eq('is_stable', true)
    .not('android_apk_path', 'is', null)
    .gt('android_version_code', 0)
    .order('android_version_code', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) throw error

  const row = data as unknown as AndroidApkRow | null
  if (
    !row?.version ||
    !row.android_version_code ||
    !row.android_apk_path?.trim()
  ) {
    return FALLBACK_ANDROID_APK
  }

  return {
    version: row.version,
    versionCode: row.android_version_code,
    path: row.android_apk_path.trim(),
    sizeBytes:
      typeof row.android_apk_size_bytes === 'number'
        ? row.android_apk_size_bytes
        : null,
  }
}

export function useLatestAndroidApk() {
  const query = useQuery({
    queryKey: [LATEST_ANDROID_APK_QUERY_KEY],
    queryFn: fetchLatestAndroidApk,
    staleTime: 5 * 60_000,
  })

  const info = query.data ?? FALLBACK_ANDROID_APK
  return {
    ...info,
    url: androidApkPublicUrl(info.path),
  }
}
