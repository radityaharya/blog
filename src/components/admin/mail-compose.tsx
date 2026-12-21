import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2, Paperclip, Send, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '#/components/ui/button'
import { Dialog, DialogContent } from '#/components/ui/dialog'
import { fieldClass } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import { useToast } from '#/components/ui/toast'
import { MAIL_IDENTITIES, type MailMessage } from '#/lib/mail'
import { qk } from '#/lib/queries'
import { adminMailSend } from '#/server/fns/mail'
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
  return (
    <Dialog open={!!seed} onOpenChange={(o) => !o && onClose()}>
      {seed ? (
        <DialogContent size="lg" title={seed.replyTo ? 'Reply' : 'New message'}>
          <Form seed={seed} onClose={onClose} />
        </DialogContent>
      ) : null}
    </Dialog>
  )
}

function Form({ seed, onClose }: { seed: ComposeSeed; onClose: () => void }) {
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
      onClose()
      await queryClient.invalidateQueries({ queryKey: [...qk.admin, 'mail'] })
    },
    onError: (err) => toast.error('Could not send', errorMessage(err)),
  })

  const row = 'flex items-center gap-2 border-b border-border px-4'
  const label = 'w-12 shrink-0 text-xs text-text-3'
  const bare = 'h-10 min-w-0 flex-1 bg-transparent text-sm outline-0 placeholder:text-text-3'

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        send.mutate()
      }}
      className="flex min-h-0 flex-col"
    >
      <div className="border-t border-border">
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
            placeholder="name@example.com, another@example.com"
            className={bare}
            aria-label="To"
          />
          {!showCc ? (
            <button type="button" onClick={() => setShowCc(true)} className="cursor-pointer text-xs text-text-3 hover:text-foreground">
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

      <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-2">
        <Textarea
          autoFocus={!!seed.to}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={12}
          aria-label="Message"
          placeholder="Write your message"
          className="min-h-56 border-0 px-0 shadow-none focus:shadow-none"
          onFocus={(e) => {
            if (seed.replyTo && text === seed.text) e.currentTarget.setSelectionRange(0, 0)
          }}
        />
        {files.length ? (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`} className="flex items-center gap-1.5 rounded-full border border-border bg-panel py-1 pr-1 pl-3 text-xs">
                <span className="max-w-40 truncate">{f.name}</span>
                <span className="text-text-3">{Math.max(1, Math.round(f.size / 1024))} KB</span>
                <button
                  type="button"
                  aria-label={`Remove ${f.name}`}
                  onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}
                  className="grid size-5 cursor-pointer place-items-center rounded-full hover:bg-muted"
                >
                  <X className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="flex items-center gap-2 border-t border-border p-3">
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
        {total > MAX_TOTAL ? <span className="text-xs text-destructive-text">Over 18 MB</span> : null}
        <span className="flex-1" />
        <Button type="button" variant="default" onClick={onClose} disabled={send.isPending}>
          Discard
        </Button>
        <Button type="submit" variant="ink" disabled={send.isPending || !to.trim() || !subject.trim() || !text.trim()}>
          {send.isPending ? <Loader2 className="animate-spin" /> : <Send />} Send
        </Button>
      </div>
    </form>
  )
}

export { fieldClass }
