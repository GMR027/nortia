import { supabase } from '../../lib/supabase'
import type {
  AnnouncementRead,
  NoticeRow,
  NoticeSeverity,
} from './types'

const NOTICE_COLUMNS =
  'id,title_es,title_en,body_es,body_en,severity,link_url,starts_at,ends_at,is_active,created_at'

export async function fetchActiveNotices(): Promise<NoticeRow[]> {
  const now = new Date().toISOString()
  const { data, error } = await supabase
    .from('notices')
    .select(NOTICE_COLUMNS)
    .eq('is_active', true)
    .lte('starts_at', now)
    .or(`ends_at.is.null,ends_at.gt.${now}`)
    .order('starts_at', { ascending: false })

  if (error) throw error
  return (data ?? []) as NoticeRow[]
}

export async function fetchNoticeHistory(): Promise<NoticeRow[]> {
  const now = new Date().toISOString()
  const { data, error } = await supabase
    .from('notices')
    .select(NOTICE_COLUMNS)
    .lte('starts_at', now)
    .order('starts_at', { ascending: false })

  if (error) throw error
  return (data ?? []) as NoticeRow[]
}

export async function fetchAnnouncementReads(
  userId: string,
): Promise<AnnouncementRead[]> {
  const { data, error } = await supabase
    .from('announcement_reads')
    .select('announcement_id,read_at,dismissed_at')
    .eq('user_id', userId)

  if (error) throw error
  return (data ?? []) as AnnouncementRead[]
}

export async function recordAnnouncementRead(
  userId: string,
  announcementId: string,
  existing: AnnouncementRead | undefined,
  mode: 'read' | 'dismiss',
): Promise<AnnouncementRead> {
  const now = new Date().toISOString()
  const row = {
    user_id: userId,
    announcement_id: announcementId,
    read_at: existing?.read_at ?? now,
    dismissed_at:
      mode === 'dismiss' ? now : (existing?.dismissed_at ?? null),
  }

  const { error } = await supabase
    .from('announcement_reads')
    .upsert(row, { onConflict: 'user_id,announcement_id' })

  if (error) throw error
  return {
    announcement_id: announcementId,
    read_at: row.read_at,
    dismissed_at: row.dismissed_at,
  }
}

export const SEVERITY_LABELS: Record<NoticeSeverity, string> = {
  info: 'info',
  warning: 'warning',
  critical: 'critical',
}
