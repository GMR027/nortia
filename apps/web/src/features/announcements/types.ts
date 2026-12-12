export type NoticeSeverity = 'info' | 'warning' | 'critical'

export type NoticeRow = {
  id: string
  title_es: string
  title_en: string
  body_es: string
  body_en: string
  severity: NoticeSeverity
  link_url: string | null
  starts_at: string
  ends_at: string | null
  is_active: boolean
  created_at: string
}

export type AnnouncementRead = {
  announcement_id: string
  read_at: string | null
  dismissed_at: string | null
}

export const ANNOUNCEMENTS_QUERY_KEY = 'announcements'
export const ANNOUNCEMENT_READS_QUERY_KEY = 'announcement-reads'

export function noticeTitle(notice: NoticeRow, locale: string): string {
  return locale === 'en' ? notice.title_en : notice.title_es
}

export function noticeBody(notice: NoticeRow, locale: string): string {
  return locale === 'en' ? notice.body_en : notice.body_es
}
