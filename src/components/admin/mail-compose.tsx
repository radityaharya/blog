import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2, Paperclip, Send, X } from 'lucide-react'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { Button } from '#/components/ui/button'
import { Dialog, DialogContent, DialogFooter, dialogFormClass } from '#/components/ui/dialog'
import { Textarea } from '#/components/ui/textarea'
import { useToast } from '#/components/ui/toast'
import { MAIL_IDENTITIES, type MailMessage } from '#/lib/mail'
import { qk } from '#/lib/queries'
import { adminMailSend } from '#/server/fns/mail'
import { cn } from '#/lib/utils'
import { ConfirmDialog } from './confirm-dialog'
import { errorMessage } from './utils'

export interface ComposeSeed {
  from?: string
  to?: string
  cc?: string
  subject?: string
  text?: string
  replyTo?: string
}

const MAX_TOTAL = 18 * 1024 * 1024

const addresses = (v: string) =>
  v
    .split(/[,;\s]+/)
    .map((a) => a.trim().replace(/^<|>$/g, ''))
    .filter(Boolean)

const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })

const when = (ms: number) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

/** Prefill for replying to a message: quoted original, Re: subject, the address it came in on as From. */
export function replySeed(m: MailMessage, all: boolean): ComposeSeed {
  const mine = new Set(MAIL_IDENTITIES)
  const quoted = (m.text ?? '')
    .trim()
    .split('\n')
    .map((l) => `> ${l}`)
    .join('\n')
  const to = m.direction === 'out' ? m.to : [m.fromAddr]
  const cc = all ? [...m.to, ...m.cc].filter((a) => !mine.has(a) && !to.includes(a)) : []
  const from = m.direction === 'out' ? m.fromAddr : (m.rcpt && mine.has(m.rcpt) ? m.rcpt : m.to.find((a) => mine.has(a)))
  return {
    from,
    to: to.join(', '),
    cc: cc.join(', '),
    subject: /^re:/i.test(m.subject) ? m.subject : `Re: ${m.subject}`,
    text: `\n\nOn ${when(m.createdAt)}, ${m.fromName || m.fromAddr} wrote:\n${quoted}`,
    replyTo: m.id,
  }
}

export function ComposeDialog({ seed, onClose }: { seed: ComposeSeed | null; onClose: () => void }) {
  // Closing throws the message away, so ask first once something was written.
  const changed = useRef(false)
  const [asking, setAsking] = useState(false)
  const leave = () => {
    changed.current = false
    setAsking(false)
    onClose()
  }
  const tryClose = () => (changed.current ? setAsking(true) : leave())
  return (
    <Dialog open={!!seed} onOpenChange={(o) => !o && tryClose()}>
      {seed ? (
        <DialogContent size="lg" title={seed.replyTo ? 'Reply' : /^fwd:/i.test(seed.subject ?? '') ? 'Forward' : 'New message'}>
          <Form seed={seed} changed={changed} onSent={leave} onDiscard={tryClose} />
          <ConfirmDialog
            open={asking}
            onOpenChange={setAsking}
            title="Discard this message?"
            description="It is not saved anywhere else."
            confirmLabel="Discard"
            cancelLabel="Keep writing"
            danger
            onConfirm={leave}
          />
        </DialogContent>
      ) : null}
    </Dialog>
  )
}

function Form({ seed, changed, onSent, onDiscard }: { seed: ComposeSeed; changed: RefObject<boolean>; onSent: () => void; onDiscard: () => void }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [from, setFrom] = useState(seed.from && MAIL_IDENTITIES.includes(seed.from) ? seed.from : MAIL_IDENTITIES[0]!)
  const [to, setTo] = useState(seed.to ?? '')
  const [cc, setCc] = useState(seed.cc ?? '')
  const [showCc, setShowCc] = useState(!!seed.cc)
  const [subject, setSubject] = useState(seed.subject ?? '')
  const [text, setText] = useState(seed.text ?? '')
  const [files, setFiles] = useState<File[]>([])
  const pick = useRef<HTMLInputElement>(null)
  const total = files.reduce((n, f) => n + f.size, 0)
  const dirty = to !== (seed.to ?? '') || cc !== (seed.cc ?? '') || subject !== (seed.subject ?? '') || text !== (seed.text ?? '') || files.length > 0
  useEffect(() => {
    changed.current = dirty
  }, [changed, dirty])
  const missing = [!to.trim() && 'a recipient', !subject.trim() && 'a subject', !text.trim() && 'a message'].filter(Boolean)

  const send = useMutation({
    mutationFn: async () => {
      if (total > MAX_TOTAL) throw new Error('Attachments are too large (18 MB at most in total).')
      const attachments = await Promise.all(
        files.map(async (f) => ({ filename: f.name, type: f.type || 'application/octet-stream', base64: await toBase64(f) })),
      )
      return adminMailSend({ data: { from, to: addresses(to), cc: addresses(cc), subject, text, replyTo: seed.replyTo, attachments } })
    },
    onSuccess: async () => {
      toast.success('Sent', 'The message is on its way.')
      onSent()
      await queryClient.invalidateQueries({ queryKey: [...qk.admin, 'mail'] })
    },
    onError: (err) => toast.error('Could not send', errorMessage(err)),
  })

  const row = 'flex items-center gap-3 border-b border-border px-5 focus-within:bg-panel'
  const label = 'w-13 shrink-0 text-[13px] text-muted-foreground'
  const bare = 'h-11 min-w-0 flex-1 bg-transparent text-sm outline-0 placeholder:text-muted-foreground touch:text-base'

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        send.mutate()
      }}
      className={dialogFormClass}
    >
      <div className="shrink-0">
        <label className={row}>
          <span className={label}>From</span>
          <select value={from} onChange={(e) => setFrom(e.target.value)} className={`${bare} cursor-pointer`}>
            {MAIL_IDENTITIES.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className={row}>
          <span className={label}>To</span>
          <input
            autoFocus={!seed.to}
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="name@example.com"
            className={bare}
            aria-label="To"
          />
          {!showCc ? (
            <button type="button" onClick={() => setShowCc(true)} aria-label="Add Cc" className="-mr-2 grid h-11 min-w-11 cursor-pointer place-items-center text-[13px] text-muted-foreground hover:text-foreground">
              Cc
            </button>
          ) : null}
        </label>
        {showCc ? (
          <label className={row}>
            <span className={label}>Cc</span>
            <input value={cc} onChange={(e) => setCc(e.target.value)} className={bare} aria-label="Cc" />
          </label>
        ) : null}
        <label className={row}>
          <span className={label}>Subject</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={300} className={bare} aria-label="Subject" />
        </label>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-3">
        <Textarea
          autoFocus={!!seed.to}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={12}
          aria-label="Message"
          placeholder="Write your message"
          className="min-h-56 flex-1 resize-none border-0 px-0 shadow-none focus:shadow-none"
          onFocus={(e) => {
            if (seed.replyTo && text === seed.text) e.currentTarget.setSelectionRange(0, 0)
          }}
        />
        {files.length ? (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`} className="flex items-center gap-1.5 rounded-full border border-border bg-panel py-0.5 pr-0.5 pl-3 text-[13px]">
                <span className="max-w-40 truncate">{f.name}</span>
                <span className="font-mono text-xs text-muted-foreground">{Math.max(1, Math.round(f.size / 1024))} KB</span>
                <button
                  type="button"
                  aria-label={`Remove ${f.name}`}
                  onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}
                  className="grid size-7 touch:size-11 cursor-pointer place-items-center rounded-full hover:bg-muted"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <DialogFooter className="flex-nowrap max-sm:px-3 max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <input
          ref={pick}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            setFiles((cur) => [...cur, ...Array.from(e.target.files ?? [])].slice(0, 10))
            e.target.value = ''
          }}
        />
        <Button type="button" variant="ghost" size="sm" onClick={() => pick.current?.click()}>
          <Paperclip /> Attach
        </Button>
        <span className={cn('min-w-0 flex-1 truncate text-xs', total > MAX_TOTAL ? 'text-destructive-text' : 'text-muted-foreground')}>
          {total > MAX_TOTAL ? 'Over 18 MB' : files.length ? `${files.length} attached` : ''}
        </span>
        <Button type="button" variant="ghost" onClick={onDiscard} disabled={send.isPending}>
          Discard
        </Button>
        <Button type="submit" variant="primary" disabled={send.isPending || missing.length > 0 || total > MAX_TOTAL} title={missing.length ? `Add ${missing.join(', ')} first` : undefined}>
          {send.isPending ? <Loader2 className="animate-spin" /> : <Send />} Send
        </Button>
      </DialogFooter>
    </form>
  )
}
