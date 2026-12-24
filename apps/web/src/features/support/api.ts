import { supabase } from '../../lib/supabase'
import type {
  SupportCategory,
  SupportConversation,
  SupportMessage,
} from './types'

export async function fetchSupportInbox(
  team: boolean,
): Promise<SupportConversation[]> {
  const { data, error } = await supabase.rpc('support_inbox', { p_team: team })
  if (error) throw error
  return (data ?? []) as SupportConversation[]
}

export async function fetchSupportMessages(
  ticketId: string,
): Promise<SupportMessage[]> {
  const { data, error } = await supabase
    .from('support_messages')
    .select('id,from_team,body,created_at')
    .eq('ticket_id', ticketId)
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) throw error
  return ((data ?? []) as SupportMessage[]).reverse()
}

export async function sendSupportMessage(
  ticketId: string,
  body: string,
): Promise<void> {
  const { error } = await supabase.rpc('support_send_message', {
    p_ticket_id: ticketId,
    p_body: body,
  })
  if (error) throw error
}

export async function markSupportRead(ticketId: string): Promise<void> {
  const { error } = await supabase.rpc('support_mark_read', {
    p_ticket_id: ticketId,
  })
  if (error) throw error
}

export type SupportAttachment = {
  file: File
} | null

export type CreateTicketInput = {
  subject: string
  message: string
  category: SupportCategory
  attachment: SupportAttachment
}

export async function createSupportTicket(
  input: CreateTicketInput,
  userId: string,
): Promise<{ id: string; ticket_number: number }> {
  let attachment:
    | {
        bucket: string
        path: string
        name: string
        mime: string
        size: number
      }
    | null = null

  if (input.attachment) {
    const file = input.attachment.file
    const safeName = file.name
      .normalize('NFKD')
      .replace(/[^\w.-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(-160) || 'adjunto'
    const path = `${userId}/${crypto.randomUUID()}-${safeName}`
    const { error: uploadError } = await supabase.storage
      .from('_support')
      .upload(path, file, {
        contentType: file.type,
        upsert: false,
      })

    if (uploadError) throw uploadError

    attachment = {
      bucket: '_support',
      path,
      name: file.name.slice(0, 180),
      mime: file.type,
      size: file.size,
    }
  }

  const { data, error } = await supabase.rpc('support_create_ticket', {
    p_subject: input.subject,
    p_message: input.message,
    p_category: input.category,
    p_attachment_bucket: attachment?.bucket ?? null,
    p_attachment_path: attachment?.path ?? null,
    p_attachment_name: attachment?.name ?? null,
    p_attachment_mime_type: attachment?.mime ?? null,
    p_attachment_size_bytes: attachment?.size ?? null,
  })

  if (error) {
    if (attachment) {
      await supabase.storage.from('_support').remove([attachment.path])
    }
    throw error
  }

  return data as { id: string; ticket_number: number }
}

export async function signedSupportUrl(
  bucket: string,
  path: string,
): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, 60 * 60)
  if (error) return null
  return data?.signedUrl ?? null
}
