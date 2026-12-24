import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { LoaderCircle, MessageSquare, RefreshCw } from 'lucide-react'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogFooter,
} from '../../components/ui/dialog'
import { Textarea } from '../../components/ui/textarea'
import { formatDateTime } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import type {
  AdminOption,
  SupportTicketRow,
} from '../../lib/types'

const STATUSES: SupportTicketRow['status'][] = [
  'open',
  'in_progress',
  'waiting_user',
  'resolved',
  'closed',
]

// Las notas internas se piden aparte para que la persona del ticket no pueda
// seleccionarlas desde la API pública.
const TICKET_COLUMNS =
  'id,ticket_number,user_id,subject,description,category,priority,status,assigned_to,attachment_bucket,attachment_path,attachment_name,attachment_mime_type,attachment_size_bytes,created_at,updated_at,closed_at'

type SupportMessage = {
  id: string
  from_team: boolean
  body: string
  created_at: string
}

function statusTone(status: SupportTicketRow['status']) {
  if (status === 'open') return 'warning' as const
  if (status === 'in_progress') return 'accent' as const
  if (status === 'resolved') return 'success' as const
  if (status === 'closed') return 'neutral' as const
  return 'neutral' as const
}

export function TicketsPage() {
  const { t } = useTranslation(['admin', 'common'])
  const { locale } = useLocale()
  const [rows, setRows] = useState<SupportTicketRow[]>([])
  const [admins, setAdmins] = useState<AdminOption[]>([])
  const [profiles, setProfiles] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [actionError, setActionError] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<'all' | SupportTicketRow['status']>('all')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [reply, setReply] = useState('')
  const [assignedTo, setAssignedTo] = useState('')
  const [status, setStatus] = useState<SupportTicketRow['status']>('open')
  const [messages, setMessages] = useState<SupportMessage[]>([])
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const selected = rows.find((row) => row.id === selectedId) ?? null

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)
    const [ticketsResult, adminsResult] = await Promise.all([
      supabase
        .from('support_tickets')
        .select(TICKET_COLUMNS)
        .order('created_at', { ascending: false }),
      supabase
        .from('profiles')
        .select('id,username,display_name,role')
        .eq('is_admin', true)
        .order('username'),
    ])

    if (ticketsResult.error || adminsResult.error) {
      setError(true)
      setRows([])
      setLoading(false)
      return
    }

    const tickets = (ticketsResult.data ?? []) as SupportTicketRow[]
    setRows(tickets)
    setAdmins((adminsResult.data ?? []) as AdminOption[])

    const userIds = [...new Set(tickets.map((ticket) => ticket.user_id))]
    if (userIds.length > 0) {
      const { data: profileRows } = await supabase
        .from('profiles')
        .select('id,username,display_name')
        .in('id', userIds)
      const nextProfiles: Record<string, string> = {}
      for (const profile of profileRows ?? []) {
        nextProfiles[profile.id] =
          profile.username || profile.display_name || profile.id.slice(0, 8)
      }
      setProfiles(nextProfiles)
    } else {
      setProfiles({})
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!selected) {
      setAssignedTo('')
      setStatus('open')
      return
    }
    setAssignedTo(selected.assigned_to ?? '')
    setStatus(selected.status)
  }, [selected])

  const loadMessages = useCallback(async () => {
    if (!selectedId) return
    const { data } = await supabase
      .from('support_messages')
      .select('id,from_team,body,created_at')
      .eq('ticket_id', selectedId)
      .order('created_at', { ascending: false })
      .limit(500)
    if (data) setMessages((data as SupportMessage[]).reverse())
    void supabase.rpc('support_mark_read', { p_ticket_id: selectedId }).then()
  }, [selectedId])

  // Cada conversación empieza con la respuesta vacía y se actualiza en vivo.
  useEffect(() => {
    setReply('')
    setMessages([])
    if (!selectedId) return
    void loadMessages()
    const channel = supabase
      .channel(`support-admin:${selectedId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'support_messages',
          filter: `ticket_id=eq.${selectedId}`,
        },
        () => void loadMessages(),
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [loadMessages, selectedId])

  const loadDetail = useCallback(async () => {
    if (!selectedId) {
      setMessages([])
      setAttachmentUrl(null)
      return
    }

    const { data } = await supabase.rpc('admin_ticket_detail', {
      p_ticket_id: selectedId,
    })
    if (!data) return
    const detail = data as SupportTicketRow

    if (detail.attachment_bucket && detail.attachment_path) {
      const { data: signed } = await supabase.storage
        .from(detail.attachment_bucket)
        .createSignedUrl(detail.attachment_path, 60 * 60)
      setAttachmentUrl(signed?.signedUrl ?? null)
    } else {
      setAttachmentUrl(null)
    }
  }, [selectedId])

  useEffect(() => {
    void loadDetail()
  }, [loadDetail])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return rows.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false
      if (!term) return true
      return (
        row.subject.toLowerCase().includes(term) ||
        row.description.toLowerCase().includes(term) ||
        (profiles[row.user_id] ?? '').toLowerCase().includes(term)
      )
    })
  }, [profiles, rows, search, statusFilter])

  const showNotice = (key: string) => {
    setNotice(t(`tickets.${key}`))
    setActionError(false)
  }

  const saveAssignment = async () => {
    if (!selected) return
    setBusy(true)
    setActionError(false)
    const { error: rpcError } = await supabase.rpc('admin_assign_ticket', {
      p_ticket_id: selected.id,
      p_admin_id: assignedTo || null,
    })
    setBusy(false)
    if (rpcError) {
      setActionError(true)
      return
    }
    showNotice('assignedNotice')
    await load()
  }

  const saveStatus = async () => {
    if (!selected) return
    setBusy(true)
    setActionError(false)
    const { error: rpcError } = await supabase.rpc('admin_set_ticket_status', {
      p_ticket_id: selected.id,
      p_status: status,
    })
    setBusy(false)
    if (rpcError) {
      setActionError(true)
      return
    }
    showNotice('statusSaved')
    await load()
  }

  const saveReply = async () => {
    if (!selected || !reply.trim()) return
    setBusy(true)
    setActionError(false)
    const { error: rpcError } = await supabase.rpc('admin_reply_ticket', {
      p_ticket_id: selected.id,
      p_notes: reply,
    })
    setBusy(false)
    if (rpcError) {
      setActionError(true)
      return
    }
    setReply('')
    showNotice('replied')
    await Promise.all([load(), loadMessages()])
  }

  const adminName = (id: string | null) => {
    if (!id) return t('tickets.unassigned')
    const admin = admins.find((item) => item.id === id)
    return admin?.username || admin?.display_name || id.slice(0, 8)
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-mercedes-accent">
            {t('eyebrow')}
          </p>
          <h1 className="mt-2 text-title font-semibold leading-tight sm:text-headline">
            {t('tickets.title')}
          </h1>
          <p className="mt-2 text-base text-map-muted">
            {t('tickets.subtitle')}
          </p>
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw aria-hidden="true" size={16} className={loading ? 'animate-spin' : ''} />
          {t('tickets.refresh')}
        </Button>
      </header>

      {notice ? (
        <p role="status" className="mt-4 rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm text-success">
          {notice}
        </p>
      ) : null}

      {actionError ? (
        <p role="alert" className="mt-4 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {t('tickets.actionError')}
        </p>
      ) : null}

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[16rem_1fr]">
        <label className="grid gap-1.5">
          <span className="text-sm font-semibold">{t('tickets.filterStatus')}</span>
          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as 'all' | SupportTicketRow['status'])
            }
            className="min-h-11 rounded-lg border border-map-border bg-map-primary px-3 text-sm text-map-text"
          >
            <option value="all">{t('tickets.all')}</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`tickets.status.${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5">
          <span className="text-sm font-semibold">{t('tickets.search')}</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('tickets.searchPlaceholder')}
            className="min-h-11 rounded-lg border border-map-border bg-map-primary px-3 text-base text-map-text placeholder:text-map-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
        </label>
      </div>

      <Card className="mt-5">
        <CardContent className="p-0">
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[56rem] border-collapse text-left">
              <thead className="border-b border-map-border text-xs uppercase tracking-wide text-map-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">{t('tickets.subject')}</th>
                  <th className="px-4 py-3 font-semibold">{t('tickets.user')}</th>
                  <th className="px-4 py-3 font-semibold">{t('tickets.priority')}</th>
                  <th className="px-4 py-3 font-semibold">{t('tickets.statusLabel')}</th>
                  <th className="px-4 py-3 font-semibold">{t('tickets.assigned')}</th>
                  <th className="px-4 py-3 font-semibold">{t('tickets.created')}</th>
                  <th className="px-4 py-3 text-right font-semibold">{t('tickets.open')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-map-border/70">
                {loading ? (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-map-muted"><LoaderCircle aria-hidden="true" size={17} className="mx-auto mb-2 animate-spin" />{t('tickets.loading')}</td></tr>
                ) : error ? (
                  <tr><td colSpan={7} className="px-4 py-8 text-center"><div className="grid justify-items-center gap-3 text-sm text-danger">{t('tickets.error')}<Button type="button" size="sm" variant="secondary" onClick={() => void load()}>{t('common:retry')}</Button></div></td></tr>
                ) : filtered.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-map-muted">{t('tickets.empty')}</td></tr>
                ) : filtered.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-map-primary/40">
                    <td className="max-w-xs px-4 py-3 text-sm font-semibold">
                      <span className="font-mono text-xs text-mercedes-accent">
                        #{String(row.ticket_number).padStart(6, '0')}
                      </span>
                      <span className="mt-0.5 block">{row.subject}</span>
                      <span className="mt-0.5 block truncate text-xs font-normal text-map-muted">{row.description}</span>
                    </td>
                    <td className="px-4 py-3 text-sm text-map-muted">{profiles[row.user_id] ?? row.user_id.slice(0, 8)}</td>
                    <td className="px-4 py-3 text-sm">{t(`tickets.priorities.${row.priority}`)}</td>
                    <td className="px-4 py-3"><Badge tone={statusTone(row.status)}>{t(`tickets.status.${row.status}`)}</Badge></td>
                    <td className="px-4 py-3 text-sm text-map-muted">{adminName(row.assigned_to)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-map-muted">{formatDateTime(row.created_at, locale)}</td>
                    <td className="px-4 py-3 text-right">
                      <Button type="button" size="sm" variant="secondary" onClick={() => setSelectedId(row.id)}>
                        <MessageSquare aria-hidden="true" size={16} />
                        {t('tickets.open')}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelectedId(null)}>
        <DialogContent className="max-w-2xl" title={selected?.subject ?? ''} description={selected ? profiles[selected.user_id] ?? selected.user_id : ''}>
          {selected ? (
            <div className="grid gap-4">
              <ol
                aria-label={t('tickets.conversation')}
                aria-live="polite"
                tabIndex={0}
                className="grid max-h-80 content-start gap-2 overflow-y-auto rounded-xl border border-map-border bg-map-primary p-3 text-sm focus-visible:outline-2 focus-visible:outline-focus"
              >
                {messages.map((message) => (
                  <li
                    key={message.id}
                    className={`w-fit max-w-[85%] rounded-xl border px-3 py-2 ${
                      message.from_team
                        ? 'justify-self-end border-mercedes-accent/40 bg-mercedes-accent/10'
                        : 'border-map-border bg-map-elevated'
                    }`}
                  >
                    <p className="text-xs font-semibold text-map-muted">
                      {message.from_team
                        ? t('tickets.team')
                        : (profiles[selected.user_id] ?? t('tickets.user'))}
                      {' · '}
                      {formatDateTime(message.created_at, locale)}
                    </p>
                    <p className="mt-1 whitespace-pre-line break-words leading-relaxed">
                      {message.body}
                    </p>
                  </li>
                ))}
              </ol>

              {selected.attachment_name ? (
                <div className="rounded-xl border border-map-border bg-map-primary p-4 text-sm">
                  <p className="font-semibold">{t('tickets.attachment')}</p>
                  {attachmentUrl ? (
                    <a
                      href={attachmentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex min-h-11 items-center text-mercedes-accent underline underline-offset-4"
                    >
                      {selected.attachment_name}
                    </a>
                  ) : (
                    <p className="mt-1 text-map-muted">{selected.attachment_name}</p>
                  )}
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('tickets.assigned')}</span>
                  <select
                    value={assignedTo}
                    onChange={(event) => setAssignedTo(event.target.value)}
                    className="min-h-11 rounded-lg border border-map-border bg-map-primary px-3 text-sm text-map-text"
                  >
                    <option value="">{t('tickets.unassigned')}</option>
                    {admins.map((admin) => (
                      <option key={admin.id} value={admin.id}>
                        {admin.username || admin.display_name || admin.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1.5">
                  <span className="text-sm font-semibold">{t('tickets.statusLabel')}</span>
                  <select
                    value={status}
                    onChange={(event) => setStatus(event.target.value as SupportTicketRow['status'])}
                    className="min-h-11 rounded-lg border border-map-border bg-map-primary px-3 text-sm text-map-text"
                  >
                    {STATUSES.map((value) => (
                      <option key={value} value={value}>{t(`tickets.status.${value}`)}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" size="sm" variant="secondary" onClick={() => void saveAssignment()} disabled={busy}>
                  {t('tickets.saveAssignment')}
                </Button>
                <Button type="button" size="sm" variant="secondary" onClick={() => void saveStatus()} disabled={busy}>
                  {t('tickets.saveStatus')}
                </Button>
              </div>

              <label className="grid gap-1.5">
                <span className="text-sm font-semibold">{t('tickets.reply')}</span>
                <Textarea
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                  placeholder={t('tickets.replyPlaceholder')}
                  maxLength={4000}
                  className="min-h-32"
                  disabled={selected.status === 'closed'}
                />
              </label>

              <DialogFooter>
                <Button type="button" variant="secondary" onClick={() => setSelectedId(null)} disabled={busy}>
                  {t('common:close')}
                </Button>
                <Button
                  type="button"
                  onClick={() => void saveReply()}
                  disabled={busy || !reply.trim() || selected.status === 'closed'}
                >
                  {busy ? t('tickets.saving') : t('tickets.sendReply')}
                </Button>
              </DialogFooter>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
