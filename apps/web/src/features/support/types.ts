export type SupportCategory =
  | 'bug'
  | 'feature'
  | 'account'
  | 'map'
  | 'other'
  | 'route'
  | 'offline'
  | 'billing'

export type SupportTicketStatus =
  | 'open'
  | 'in_progress'
  | 'waiting_user'
  | 'resolved'
  | 'closed'

export type SupportConversation = {
  id: string
  ticket_number: number
  subject: string
  category: SupportCategory
  status: SupportTicketStatus
  /** Quién escribió; solo llega en la bandeja del equipo. */
  person: string | null
  last_body: string | null
  last_from_team: boolean
  last_at: string
  unread: boolean
  attachment_bucket: string | null
  attachment_path: string | null
  attachment_name: string | null
}

export type SupportMessage = {
  id: string
  from_team: boolean
  body: string
  created_at: string
}

/** Los mismos límites que aplica la base. */
export function supportMessageLimit(team: boolean): number {
  return team ? 4_000 : 2_000
}

export function formatSupportDate(value: string, locale: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(locale === 'en' ? 'en' : 'es', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export const SUPPORT_CATEGORIES: SupportCategory[] = [
  'bug',
  'feature',
  'account',
  'map',
  'other',
]

export function formatTicketNumber(value: number): string {
  return `#${String(value).padStart(6, '0')}`
}

export function supportStatusTone(
  status: SupportTicketStatus,
): 'accent' | 'success' | 'warning' | 'neutral' {
  if (status === 'open') return 'warning'
  if (status === 'in_progress') return 'accent'
  if (status === 'resolved') return 'success'
  return 'neutral'
}

export function isTeamRole(role: string | null | undefined): boolean {
  return role === 'admin' || role === 'super_admin'
}
