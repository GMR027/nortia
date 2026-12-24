import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useLocale } from '@nortia/shared/i18n'
import { LoaderCircle, Paperclip, Send } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import {
  fetchSupportMessages,
  markSupportRead,
  sendSupportMessage,
  signedSupportUrl,
} from './api'
import {
  formatSupportDate,
  supportMessageLimit,
  type SupportConversation,
} from './types'

/** Hilo de una conversación. `team` indica que contesta el equipo. */
export function SupportThread({
  conversation,
  team,
}: {
  conversation: SupportConversation
  team: boolean
}) {
  const { t } = useTranslation(['support', 'common'])
  const { locale } = useLocale()
  const queryClient = useQueryClient()
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState(false)
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const ticketId = conversation.id
  const closed = conversation.status === 'closed'

  const messagesQuery = useQuery({
    queryKey: ['support-messages', ticketId],
    queryFn: () => fetchSupportMessages(ticketId),
    // Respaldo por si el canal en vivo se corta.
    refetchInterval: 30_000,
  })
  const messages = messagesQuery.data
  const lastId = messages?.at(-1)?.id

  useEffect(() => {
    const channel = supabase
      .channel(`support:${ticketId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'support_messages',
          filter: `ticket_id=eq.${ticketId}`,
        },
        () => {
          void queryClient.invalidateQueries({
            queryKey: ['support-messages', ticketId],
          })
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [queryClient, ticketId])

  // Se marca leído cuando los mensajes ya están en pantalla.
  useEffect(() => {
    if (!lastId) return
    const list = listRef.current
    if (list) list.scrollTop = list.scrollHeight
    void markSupportRead(ticketId)
      .then(() =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: ['support-inbox'] }),
          queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        ]),
      )
      .catch(() => undefined)
  }, [lastId, queryClient, ticketId])

  const { attachment_bucket: bucket, attachment_path: path } = conversation
  useEffect(() => {
    let active = true
    setAttachmentUrl(null)
    if (bucket && path) {
      void signedSupportUrl(bucket, path).then((url) => {
        if (active) setAttachmentUrl(url)
      })
    }
    return () => {
      active = false
    }
  }, [bucket, path])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const text = body.trim()
    if (!text || sending) return
    setSending(true)
    setSendError(false)
    try {
      await sendSupportMessage(ticketId, text)
      setBody('')
      await queryClient.invalidateQueries({
        queryKey: ['support-messages', ticketId],
      })
    } catch {
      // El texto se queda escrito para poder reintentar.
      setSendError(true)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="grid gap-4">
      {conversation.attachment_name ? (
        <p className="flex items-center gap-2 text-sm">
          <Paperclip aria-hidden="true" size={15} className="text-mercedes-accent" />
          {attachmentUrl ? (
            <a
              href={attachmentUrl}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-mercedes-accent underline decoration-mercedes-accent/40 underline-offset-4"
            >
              {conversation.attachment_name}
            </a>
          ) : (
            <span className="text-map-muted">{conversation.attachment_name}</span>
          )}
        </p>
      ) : null}

      {messagesQuery.isLoading ? (
        <p className="flex items-center gap-2 text-base text-map-muted">
          <LoaderCircle aria-hidden="true" size={18} className="animate-spin" />
          {t('support:messagesLoading')}
        </p>
      ) : messagesQuery.error && !messages ? (
        <p role="alert" className="text-base text-danger">
          {t('support:messagesError')}{' '}
          <button
            type="button"
            className="min-h-11 font-semibold underline underline-offset-4"
            onClick={() => void messagesQuery.refetch()}
          >
            {t('common:retry')}
          </button>
        </p>
      ) : (
        <ol
          ref={listRef}
          aria-label={t('support:conversation')}
          aria-live="polite"
          tabIndex={0}
          className="grid max-h-[55dvh] content-start gap-3 overflow-y-auto rounded-xl border border-map-border bg-map-primary p-3 focus-visible:outline-2 focus-visible:outline-focus"
        >
          {messages?.map((message) => {
            const mine = message.from_team === team
            return (
              <li
                key={message.id}
                className={`w-fit max-w-[85%] rounded-2xl px-4 py-2.5 ${
                  mine
                    ? 'justify-self-end border border-mercedes-accent/40 bg-mercedes-accent/10'
                    : 'border border-map-border bg-map-elevated'
                }`}
              >
                <p className="text-xs font-semibold text-map-muted">
                  {mine
                    ? t('support:you')
                    : message.from_team
                      ? t('support:team')
                      : (conversation.person ?? t('support:person'))}
                  {' · '}
                  {formatSupportDate(message.created_at, locale)}
                </p>
                <p className="mt-1 whitespace-pre-line break-words text-base leading-relaxed">
                  {message.body}
                </p>
              </li>
            )
          })}
        </ol>
      )}

      {closed ? (
        <p className="text-base text-map-muted">{t('support:closedNote')}</p>
      ) : (
        <form className="grid gap-2" onSubmit={handleSubmit}>
          <label className="grid gap-1.5">
            <span className="text-sm font-semibold">
              {t('support:writeMessage')}
            </span>
            <textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              maxLength={supportMessageLimit(team)}
              rows={3}
              className="rounded-lg border border-map-border bg-map-primary px-3 py-2.5 text-base text-map-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            />
          </label>
          {sendError ? (
            <p role="alert" className="text-sm text-danger">
              {t('support:sendError')}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={sending || !body.trim()}
            className="inline-flex min-h-12 items-center justify-center gap-2 justify-self-end rounded-lg bg-mercedes-accent px-5 text-base font-semibold text-accent-contrast transition-colors hover:bg-mercedes-accent-soft disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {sending ? (
              <LoaderCircle aria-hidden="true" size={18} className="animate-spin" />
            ) : (
              <Send aria-hidden="true" size={18} />
            )}
            {t('support:send')}
          </button>
        </form>
      )}
    </div>
  )
}
