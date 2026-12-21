import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  Archive,
  ArrowLeft,
  Download,
  Forward,
  Inbox,
  Loader2,
  Mail,
  MailOpen,
  OctagonAlert,
  Paperclip,
  PenSquare,
  Reply,
  ReplyAll,
  Search,
  Send,
  Star,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ComposeDialog, replySeed, type ComposeSeed } from '#/components/admin/mail-compose'
import { MailSettingsCard } from '#/components/admin/mail-settings'
import { errorMessage } from '#/components/admin/utils'
import { Button } from '#/components/ui/button'
import { useToast } from '#/components/ui/toast'
import type { MailAction, MailMessage, MailThreadRow } from '#/lib/mail'
import { adminMailCountsQuery, adminMailListQuery, adminMailThreadQuery, qk, type MailView } from '#/lib/queries'
import { cn } from '#/lib/utils'
import { adminMailAct } from '#/server/fns/mail'

const VIEWS: { id: MailView; label: string; icon: typeof Inbox }[] = [
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'starred', label: 'Starred', icon: Star },
  { id: 'sent', label: 'Sent', icon: Send },
  { id: 'archive', label: 'Archive', icon: Archive },
  { id: 'spam', label: 'Spam', icon: OctagonAlert },
  { id: 'trash', label: 'Trash', icon: Trash2 },
]
const IDS = VIEWS.map((v) => v.id)

export const Route = createFileRoute('/admin/mail')({
  validateSearch: (s: Record<string, unknown>) => ({
    f: IDS.includes(s.f as MailView) ? (s.f as MailView) : ('inbox' as MailView),
    t: typeof s.t === 'string' && s.t ? s.t.slice(0, 60) : undefined,
    q: typeof s.q === 'string' ? s.q.slice(0, 100) : '',
    p: typeof s.p === 'number' && s.p >= 0 && s.p < 500 ? Math.floor(s.p) : 0,
  }),
  loaderDeps: ({ search }) => ({ f: search.f, q: search.q, p: search.p }),
  loader: ({ context: { queryClient }, deps }) =>
    Promise.all([queryClient.ensureQueryData(adminMailListQuery(deps.f, deps.q, deps.p)), queryClient.ensureQueryData(adminMailCountsQuery())]),
  head: () => ({ meta: [{ title: 'Mail · Admin' }] }),
  component: AdminMail,
})

const short = (ms: number) => {
  const d = new Date(ms)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  return d.toLocaleDateString(undefined, { year: '2-digit', month: 'short', day: 'numeric' })
}
const long = (ms: number) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const who = (r: { fromName: string | null; fromAddr: string }) => r.fromName || r.fromAddr
const size = (n: number) => (n > 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

function AdminMail() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const queryClient = useQueryClient()
  const toast = useToast()
  const { f, t, q, p } = search
  const { data: list } = useSuspenseQuery(adminMailListQuery(f, q, p))
  const { data: counts } = useSuspenseQuery(adminMailCountsQuery())
  const [compose, setCompose] = useState<ComposeSeed | null>(null)
  const [draft, setDraft] = useState(q)
  const [picked, setPicked] = useState<Set<string>>(new Set())

  useEffect(() => setDraft(q), [q])
  useEffect(() => setPicked(new Set()), [f, q, p])

  const go = (next: Partial<typeof search>) => navigate({ search: (cur) => ({ ...cur, ...next }) })
  const refresh = () => queryClient.invalidateQueries({ queryKey: [...qk.admin, 'mail'] })

  const act = useMutation({
    mutationFn: (v: { ids: string[]; action: MailAction }) => adminMailAct({ data: v }),
    onSuccess: refresh,
    onError: (err) => toast.error('Could not update', errorMessage(err)),
  })

  /** Every message of the chosen threads, not just the newest one. */
  const threadIds = async (rows: MailThreadRow[]) => {
    const all = await Promise.all(rows.map((r) => queryClient.fetchQuery(adminMailThreadQuery(r.threadId))))
    return all.flat().filter((m) => (f === 'starred' ? true : m.folder === f)).map((m) => m.id)
  }
  const bulk = async (action: MailAction) => {
    const rows = list.rows.filter((r) => picked.has(r.threadId))
    if (!rows.length) return
    act.mutate({ ids: await threadIds(rows), action })
    setPicked(new Set())
  }

  return (
    <div className="mx-auto flex h-[calc(100dvh-3.5rem)] w-full max-w-[1400px] flex-col px-3 py-4 sm:px-5">
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-card">
        <aside className={cn('w-52 shrink-0 flex-col border-r border-border bg-panel p-2', t ? 'hidden lg:flex' : 'hidden md:flex')}>
          <Button variant="ink" className="mb-2 w-full" onClick={() => setCompose({})}>
            <PenSquare /> Compose
          </Button>
          <nav aria-label="Folders" className="flex flex-col gap-0.5">
            {VIEWS.map((v) => {
              const unread = v.id === 'starred' ? 0 : counts.unread[v.id]
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => go({ f: v.id, t: undefined, p: 0 })}
                  aria-current={f === v.id ? 'page' : undefined}
                  className={cn(
                    'flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-sm text-text-2 transition-colors hover:bg-muted aria-[current=page]:bg-muted aria-[current=page]:font-semibold aria-[current=page]:text-foreground',
                  )}
                >
                  <v.icon className="size-4 shrink-0" strokeWidth={1.75} />
                  <span className="flex-1 text-left">{v.label}</span>
                  {unread ? <span className="rounded-full bg-brand px-1.5 py-0.5 font-mono text-[10px] text-brand-foreground">{unread}</span> : null}
                </button>
              )
            })}
          </nav>
          <div className="mt-auto pt-3">
            <MailSettingsCard />
          </div>
        </aside>

        <section className={cn('min-w-0 flex-col border-r border-border md:w-[360px] md:shrink-0', t ? 'hidden lg:flex' : 'flex flex-1 md:flex-none')}>
          <div className="flex items-center gap-2 border-b border-border p-2">
            <select
              aria-label="Folder"
              value={f}
              onChange={(e) => go({ f: e.target.value as MailView, t: undefined, p: 0 })}
              className="h-9 rounded-md border border-input bg-card px-2 text-sm md:hidden"
            >
              {VIEWS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
            <form
              className="relative min-w-0 flex-1"
              onSubmit={(e) => {
                e.preventDefault()
                go({ q: draft.trim(), t: undefined, p: 0 })
              }}
            >
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-text-3" strokeWidth={1.75} />
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Search mail"
                aria-label="Search mail"
                className="h-9 w-full rounded-md border border-input bg-card pr-3 pl-8 text-sm outline-0 focus:border-ring"
              />
            </form>
            <Button size="icon" variant="ink" className="md:hidden" aria-label="Compose" onClick={() => setCompose({})}>
              <PenSquare />
            </Button>
          </div>

          {picked.size ? (
            <div className="flex items-center gap-1 border-b border-border bg-panel px-2 py-1.5 text-xs">
              <span className="mr-1 text-text-2">{picked.size} selected</span>
              <Button size="sm" variant="ghost" onClick={() => bulk('read')}>
                <MailOpen /> Read
              </Button>
              {f !== 'archive' && f !== 'sent' ? (
                <Button size="sm" variant="ghost" onClick={() => bulk('archive')}>
                  <Archive /> Archive
                </Button>
              ) : null}
              {f === 'trash' ? (
                <Button size="sm" variant="ghost" onClick={() => bulk('delete')}>
                  <Trash2 /> Delete
                </Button>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => bulk('trash')}>
                  <Trash2 /> Trash
                </Button>
              )}
            </div>
          ) : null}

          <ul className="min-h-0 flex-1 overflow-y-auto">
            {list.rows.map((r) => {
              const unread = r.unread > 0
              return (
                <li key={r.threadId} className={cn('group flex border-b border-border', t === r.threadId && 'bg-muted')}>
                  <label className="flex cursor-pointer items-start pt-3.5 pr-0 pl-3">
                    <input
                      type="checkbox"
                      checked={picked.has(r.threadId)}
                      onChange={(e) =>
                        setPicked((cur) => {
                          const next = new Set(cur)
                          if (e.target.checked) next.add(r.threadId)
                          else next.delete(r.threadId)
                          return next
                        })
                      }
                      aria-label={`Select ${r.subject || 'message'}`}
                      className="size-3.5 cursor-pointer accent-[var(--primary)]"
                    />
                  </label>
                  <button type="button" onClick={() => go({ t: r.threadId })} className="min-w-0 flex-1 cursor-pointer px-3 py-3 text-left">
                    <div className="flex items-baseline gap-2">
                      <span className={cn('min-w-0 flex-1 truncate text-sm', unread ? 'font-semibold' : 'text-text-2')}>
                        {r.direction === 'out' ? `To: ${r.to[0] ?? ''}` : who(r)}
                        {r.count > 1 ? <span className="ml-1.5 font-mono text-[11px] font-normal text-text-3">{r.count}</span> : null}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-text-3">{short(r.createdAt)}</span>
                    </div>
                    <p className={cn('truncate text-sm', unread ? 'font-medium' : 'text-text-2')}>
                      {unread ? <span className="mr-1.5 inline-block size-1.5 rounded-full bg-brand-text align-middle" /> : null}
                      {r.subject || '(no subject)'}
                    </p>
                    <p className="flex items-center gap-1 truncate text-xs text-text-3">
                      {r.hasAttachments ? <Paperclip className="size-3 shrink-0" strokeWidth={1.75} /> : null}
                      {r.starred ? <Star className="size-3 shrink-0 fill-current" strokeWidth={1.75} /> : null}
                      <span className="truncate">{r.snippet}</span>
                    </p>
                  </button>
                </li>
              )
            })}
            {!list.rows.length ? (
              <li className="px-6 py-16 text-center">
                <Mail className="mx-auto mb-3 size-6 text-text-3" strokeWidth={1.5} />
                <p className="text-sm font-semibold">{q ? 'No matches' : f === 'inbox' ? 'Nothing here yet' : `No messages in ${f}`}</p>
                {f === 'inbox' && !q ? (
                  <p className="mt-1 text-xs text-text-2">Mail sent to contact@, hello@, raditya@ or outreach@mail.radityaharya.com lands here.</p>
                ) : null}
              </li>
            ) : null}
          </ul>

          {p > 0 || list.more ? (
            <div className="flex items-center justify-between border-t border-border p-2 text-xs">
              <Button size="sm" variant="ghost" disabled={p === 0} onClick={() => go({ p: p - 1 })}>
                Newer
              </Button>
              <span className="text-text-3">Page {p + 1}</span>
              <Button size="sm" variant="ghost" disabled={!list.more} onClick={() => go({ p: p + 1 })}>
                Older
              </Button>
            </div>
          ) : null}
        </section>

        <section className={cn('min-w-0 flex-1 flex-col', t ? 'flex' : 'hidden lg:flex')}>
          {t ? (
            <Thread
              key={t}
              threadId={t}
              folder={f}
              onBack={() => go({ t: undefined })}
              onCompose={setCompose}
              onAct={(ids, action) => act.mutate({ ids, action })}
              onGone={() => go({ t: undefined })}
            />
          ) : (
            <div className="m-auto text-center text-sm text-text-3">
              <Mail className="mx-auto mb-3 size-7" strokeWidth={1.5} />
              Select a conversation
            </div>
          )}
        </section>
      </div>

      <ComposeDialog seed={compose} onClose={() => setCompose(null)} />
    </div>
  )
}

function Thread({
  threadId,
  folder,
  onBack,
  onCompose,
  onAct,
  onGone,
}: {
  threadId: string
  folder: MailView
  onBack: () => void
  onCompose: (s: ComposeSeed) => void
  onAct: (ids: string[], action: MailAction) => void
  onGone: () => void
}) {
  const { data: messages, isLoading } = useQuery(adminMailThreadQuery(threadId))
  const queryClient = useQueryClient()
  const marked = useRef(false)

  // Opening a conversation reads it.
  useEffect(() => {
    if (!messages || marked.current) return
    const unread = messages.filter((m) => !m.read && m.direction === 'in').map((m) => m.id)
    marked.current = true
    if (unread.length) {
      void adminMailAct({ data: { ids: unread, action: 'read' } }).then(() => queryClient.invalidateQueries({ queryKey: [...qk.admin, 'mail'] }))
    }
  }, [messages, queryClient])

  if (isLoading || !messages) {
    return (
      <div className="m-auto">
        <Loader2 className="size-5 animate-spin text-text-3" />
      </div>
    )
  }
  if (!messages.length) {
    return (
      <div className="m-auto text-center text-sm text-text-3">
        This conversation is gone.
        <div className="mt-2">
          <Button size="sm" onClick={onGone}>
            Close
          </Button>
        </div>
      </div>
    )
  }

  const last = messages[messages.length - 1]!
  const ids = messages.map((m) => m.id)
  const starred = messages.some((m) => m.starred)
  const inTrash = messages.every((m) => m.folder === 'trash')
  const inbound = [...messages].reverse().find((m) => m.direction === 'in') ?? last
  const done = (action: MailAction) => {
    onAct(ids, action)
    if (action !== 'star' && action !== 'unstar' && action !== 'unread') onGone()
  }

  return (
    <>
      <div className="flex items-center gap-0.5 border-b border-border p-2">
        <Button size="icon" variant="ghost" className="lg:hidden" aria-label="Back" onClick={onBack}>
          <ArrowLeft />
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onCompose(replySeed(last, false))}>
          <Reply /> Reply
        </Button>
        <Button size="sm" variant="ghost" aria-label="Reply all" onClick={() => onCompose(replySeed(last, true))}>
          <ReplyAll /> <span className="hidden xl:inline">Reply all</span>
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label="Forward"
          onClick={() =>
            onCompose({
              subject: /^fwd?:/i.test(last.subject) ? last.subject : `Fwd: ${last.subject}`,
              text: `\n\n---------- Forwarded message ----------\nFrom: ${who(last)} <${last.fromAddr}>\nDate: ${long(last.createdAt)}\nSubject: ${last.subject}\n\n${last.text ?? ''}`,
            })
          }
        >
          <Forward /> <span className="hidden xl:inline">Forward</span>
        </Button>
        <span className="flex-1" />
        <Button size="icon" variant="ghost" aria-label={starred ? 'Unstar' : 'Star'} onClick={() => onAct(ids, starred ? 'unstar' : 'star')}>
          <Star className={cn(starred && 'fill-current')} />
        </Button>
        <Button size="icon" variant="ghost" aria-label="Mark unread" onClick={() => { onAct(ids, 'unread'); onGone() }}>
          <Mail />
        </Button>
        {folder === 'archive' || folder === 'spam' || folder === 'trash' ? (
          <Button size="sm" variant="ghost" onClick={() => done('inbox')}>
            <Undo2 /> Move to inbox
          </Button>
        ) : folder !== 'sent' ? (
          <Button size="sm" variant="ghost" aria-label="Archive" onClick={() => done('archive')}>
            <Archive /> <span className="hidden xl:inline">Archive</span>
          </Button>
        ) : null}
        {folder === 'inbox' ? (
          <Button size="icon" variant="ghost" aria-label="Report spam" onClick={() => done('spam')}>
            <OctagonAlert />
          </Button>
        ) : null}
        {inTrash ? (
          <Button size="sm" variant="danger" onClick={() => done('delete')}>
            <Trash2 /> Delete forever
          </Button>
        ) : (
          <Button size="icon" variant="ghost" aria-label="Move to trash" onClick={() => done('trash')}>
            <Trash2 />
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <h2 className="px-5 pt-5 font-display text-2xl leading-tight break-words">{(messages[0]!.subject || '(no subject)').replace(/^((re|fwd?)\s*:\s*)+/i, '')}</h2>
        <ol className="flex flex-col">
          {messages.map((m, i) => (
            <Message key={m.id} m={m} defaultOpen={i === messages.length - 1 || !m.read} />
          ))}
        </ol>
        <div className="flex gap-2 px-5 pb-6">
          <Button onClick={() => onCompose(replySeed(inbound, false))}>
            <Reply /> Reply
          </Button>
        </div>
      </div>
    </>
  )
}

function Message({ m, defaultOpen }: { m: MailMessage; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  const [images, setImages] = useState(false)
  return (
    <li className="border-b border-border px-5 py-4">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full cursor-pointer items-baseline gap-2 text-left">
        <span className="min-w-0 flex-1">
          <span className="text-sm font-semibold">{who(m)}</span>
          <span className="ml-2 text-xs text-text-3">&lt;{m.fromAddr}&gt;</span>
        </span>
        <span className="shrink-0 font-mono text-[11px] text-text-3">{long(m.createdAt)}</span>
      </button>
      <p className="mt-0.5 truncate text-xs text-text-3">
        to {m.to.join(', ')}
        {m.cc.length ? ` · cc ${m.cc.join(', ')}` : ''}
        {m.auth ? ` · ${m.auth}` : ''}
      </p>
      {open ? (
        <div className="mt-3">
          {m.html ? (
            <HtmlBody html={m.html} images={images} onLoadImages={() => setImages(true)} />
          ) : (
            <p className="text-sm leading-6 break-words whitespace-pre-wrap">{m.text || '(empty message)'}</p>
          )}
          {m.attachments.length ? (
            <ul className="mt-3 flex flex-wrap gap-2">
              {m.attachments.map((a) => (
                <li key={a.n}>
                  <a
                    href={`/api/mail/att/${m.id}/${a.n}`}
                    download
                    className="flex items-center gap-2 rounded-lg border border-border bg-panel px-3 py-2 text-xs no-underline hover:bg-muted"
                  >
                    <Download className="size-3.5" strokeWidth={1.75} />
                    <span className="max-w-48 truncate">{a.filename}</span>
                    <span className="text-text-3">{size(a.size)}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : (
        <p className="mt-1 truncate text-sm text-text-2">{m.text?.replace(/\s+/g, ' ').slice(0, 140)}</p>
      )}
    </li>
  )
}

/**
 * Sender-controlled HTML, so it is boxed in: a sandboxed frame with no scripts, links open in a new tab,
 * and a CSP that refuses remote images, fonts and styles until you choose to load images.
 */
function HtmlBody({ html, images, onLoadImages }: { html: string; images: boolean; onLoadImages: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(160)
  const remote = useMemo(() => /(src|background)\s*=\s*["']?https?:|url\(\s*["']?https?:/i.test(html), [html])
  const doc = useMemo(
    () =>
      `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><meta name="referrer" content="no-referrer">` +
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: ${images ? 'https: http:' : ''}; style-src 'unsafe-inline'; font-src data:">` +
      `<style>html{color-scheme:light}body{margin:0;font:14px/1.55 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#16140f;word-break:break-word}img{max-width:100%;height:auto}a{color:#2b5f00}blockquote{margin:0 0 0 .5em;padding-left:1em;border-left:3px solid #e2ded4;color:#5e5a51}</style>` +
      `</head><body>${html}</body></html>`,
    [html, images],
  )
  const fit = () => {
    const d = frame.current?.contentDocument
    if (d) setHeight(Math.min(Math.max(d.documentElement.scrollHeight, 60), 6000))
  }
  return (
    <div>
      {remote && !images ? (
        <p className="mb-2 flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-xs text-text-2">
          Remote images are blocked, so the sender can't tell you opened this.
          <button type="button" onClick={onLoadImages} className="cursor-pointer font-semibold text-foreground underline underline-offset-2">
            Load images
          </button>
        </p>
      ) : null}
      <iframe
        ref={frame}
        title="Message"
        srcDoc={doc}
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        referrerPolicy="no-referrer"
        onLoad={fit}
        style={{ height }}
        className="w-full rounded-md border-0 bg-white"
      />
    </div>
  )
}
