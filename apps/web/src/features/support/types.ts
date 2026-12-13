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

export type SupportTicketRow = {
  id: string
  ticket_number: number
  subject: string
  description: string
  category: SupportCategory
  status: SupportTicketStatus
  admin_notes: string | null
  admin_notes_at: string | null
  attachment_bucket: string | null
  attachment_path: string | null
  attachment_name: string | null
  attachment_mime_type: string | null
  attachment_size_bytes: number | null
  created_at: string
  updated_at: string
  closed_at: string | null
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
