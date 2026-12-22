import { useIsFetching, useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  Archive,
  ArrowLeft,
  ArrowDownUp,
  Check,
  Download,
  ListFilter,
  RefreshCw,
  Forward,
  Inbox,
  Loader2,
  Mail,
  MailOpen,
  OctagonAlert,
  Paperclip,
  MoreHorizontal,
  PenSquare,
  Reply,
  ReplyAll,
  Send,
  Star,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ConfirmDialog } from '#/components/admin/confirm-dialog'
import { chipClass, EmptyState, LocalTime, SearchField, useHydrated } from '#/components/admin/kit'
import { ComposeDialog, replySeed, type ComposeSeed } from '#/components/admin/mail-compose'
import { MailSettingsCard } from '#/components/admin/mail-settings'
import { errorMessage } from '#/components/admin/utils'
import { Button } from '#/components/ui/button'
import { Menu, MenuContent, MenuGroup, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from '#/components/ui/menu'
import { useToast } from '#/components/ui/toast'
import type { MailAction, MailMessage, MailOnly, MailSort, MailThreadRow } from '#/lib/mail'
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

/** Said out loud when the conversation leaves the list. Stars and read marks show themselves. */
const DONE: Partial<Record<MailAction, string>> = {
  archive: 'Archived',
  inbox: 'Moved to inbox',
  spam: 'Moved to spam',
  trash: 'Moved to trash',
  delete: 'Deleted',
}

export const Route = createFileRoute('/admin/mail')({
  validateSearch: (s: Record<string, unknown>) => ({
    f: IDS.includes(s.f as MailView) ? (s.f as MailView) : ('inbox' as MailView),
    t: typeof s.t === 'string' && s.t ? s.t.slice(0, 60) : undefined,
    q: typeof s.q === 'string' ? s.q.slice(0, 100) : '',
    s: s.s === 'old' || s.s === 'unread' ? (s.s as MailSort) : ('new' as MailSort),
    o: s.o === 'unread' || s.o === 'files' ? (s.o as MailOnly) : ('all' as MailOnly),
    p: typeof s.p === 'number' && s.p >= 0 && s.p < 500 ? Math.floor(s.p) : 0,
  }),
  loaderDeps: ({ search }) => ({ f: search.f, q: search.q, p: search.p, s: search.s, o: search.o }),
  loader: ({ context: { queryClient }, deps }) =>
    Promise.all([queryClient.ensureQueryData(adminMailListQuery(deps.f, deps.q, deps.p, deps.s, deps.o)), queryClient.ensureQueryData(adminMailCountsQuery())]),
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
/** The browser knows the time zone and what "today" is; the server does not, so it paints the plain UTC date first. */
function Short({ ms, className }: { ms: number; className?: string }) {
  const hydrated = useHydrated()
  return (
    <time dateTime={new Date(ms).toISOString()} title={hydrated ? long(ms) : undefined} className={className}>
      {hydrated ? short(ms) : new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}
    </time>
  )
}
const long = (ms: number) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const who = (r: { fromName: string | null; fromAddr: string }) => r.fromName || r.fromAddr
const size = (n: number) => (n > 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

function AdminMail() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const queryClient = useQueryClient()
  const toast = useToast()
  const { f, t, q, p, s: sort, o: only } = search
  const { data: list } = useSuspenseQuery(adminMailListQuery(f, q, p, sort, only))
  const { data: counts } = useSuspenseQuery(adminMailCountsQuery())
  const [deleting, setDeleting] = useState(false)
  const [compose, setCompose] = useState<ComposeSeed | null>(null)
  const [draft, setDraft] = useState(q)
  const [picked, setPicked] = useState<Set<string>>(new Set())

  useEffect(() => setDraft(q), [q])
  useEffect(() => setPicked(new Set()), [f, q, p, sort, only])

  const go = (next: Partial<typeof search>) => navigate({ search: (cur) => ({ ...cur, ...next }) })
  const refresh = () => queryClient.invalidateQueries({ queryKey: [...qk.admin, 'mail'] })

  const act = useMutation({
    mutationFn: (v: { ids: string[]; action: MailAction }) => adminMailAct({ data: v }),
    onSuccess: (_res, v) => {
      if (DONE[v.action]) toast.success(DONE[v.action]!)
      return refresh()
    },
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
    try {
      act.mutate({ ids: await threadIds(rows), action })
      setPicked(new Set())
    } catch (err) {
      toast.error('Could not update', errorMessage(err))
    }
  }

  const unreadTotal = counts.unread.inbox
  const fetching = useIsFetching({ queryKey: [...qk.admin, 'mail'] }) > 0
  const allPicked = list.rows.length > 0 && picked.size === list.rows.length

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col px-4 pt-4 pb-4 sm:px-6 sm:pt-6 sm:pb-6">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2.5 sm:gap-x-3">
        <h1 className="type-title mr-auto lg:mr-2" title={unreadTotal ? `${unreadTotal} unread` : 'All caught up'}>
          Mail
        </h1>
        <div className="order-last -mx-4 flex w-[calc(100%+2rem)] gap-1 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:w-full sm:px-0 xl:order-none xl:w-auto xl:flex-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Folders">
          {VIEWS.map((v) => {
            const unread = v.id === 'starred' ? 0 : counts.unread[v.id]
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={f === v.id}
                onClick={() => go({ f: v.id, t: undefined, p: 0 })}
                className={chipClass(f === v.id)}
              >
                {v.label}
                {unread ? <span className={cn('font-mono text-xs', f === v.id ? 'opacity-75' : 'text-brand-text')}>
                    {unread}
                    <span className="sr-only"> unread</span>
                  </span> : null}
              </button>
            )
          })}
        </div>
        <form
          role="search"
          className="min-w-0 max-sm:order-1 max-sm:w-full sm:w-52"
          onSubmit={(e) => {
            e.preventDefault()
            go({ q: draft.trim(), t: undefined, p: 0 })
          }}
        >
          <SearchField
            label="Search mail"
            value={draft}
            onChange={(v) => {
              setDraft(v)
              if (!v && q) go({ q: '', t: undefined, p: 0 })
            }}
          />
        </form>
        <MailSettingsCard />
        <Button variant="primary" onClick={() => setCompose({})}>
          <PenSquare /> Compose
        </Button>
      </div>

      <div className="mt-3 flex min-h-0 flex-1 gap-4 sm:mt-4">
        <section className={cn('min-h-0 w-full flex-col overflow-hidden rounded-2xl border border-border bg-panel md:flex md:w-[320px] md:shrink-0 lg:w-[380px]', t ? 'hidden' : 'flex')}>
          <div className="flex min-h-12 shrink-0 items-center gap-0.5 border-b border-border px-1.5 md:min-h-11 md:px-2">
            <label className="grid size-8 touch:size-11 shrink-0 cursor-pointer place-items-center rounded-sm hover:bg-muted" title="Select all">
              <input
                type="checkbox"
                checked={allPicked}
                ref={(el) => {
                  if (el) el.indeterminate = picked.size > 0 && !allPicked
                }}
                disabled={!list.rows.length}
                onChange={(e) => setPicked(e.target.checked ? new Set(list.rows.map((r) => r.threadId)) : new Set())}
                aria-label="Select all"
                className="size-4 cursor-pointer accent-[var(--primary)]"
              />
            </label>
            {picked.size ? (
              <>
                <span className="mr-auto px-1 text-[13px] font-medium" role="status">
                  {picked.size}
                  <span className="max-lg:sr-only"> selected</span>
                </span>
                <Button size="sm" variant="ghost" className="max-sm:px-2.5" onClick={() => bulk('read')}>
                  <MailOpen /> Read
                </Button>
                {f !== 'archive' && f !== 'sent' ? (
                  <Button size="sm" variant="ghost" className="max-sm:px-2.5" onClick={() => bulk('archive')}>
                    <Archive /> Archive
                  </Button>
                ) : null}
                {f === 'trash' ? (
                  <Button size="sm" variant="ghost" className="text-destructive-text hover:bg-destructive-soft" onClick={() => setDeleting(true)}>
                    <Trash2 /> Delete
                  </Button>
                ) : (
                  <Button size="sm" variant="ghost" className="max-sm:px-2.5" onClick={() => bulk('trash')}>
                    <Trash2 /> Trash
                  </Button>
                )}
              </>
            ) : (
              <>
                <span className="min-w-0 flex-1 truncate px-1 text-[13px] text-muted-foreground">
                  {list.rows.length ? `${list.rows.length}${list.more ? '+' : ''} conversation${list.rows.length === 1 && !list.more ? '' : 's'}` : 'No conversations'}
                  {only !== 'all' ? (only === 'unread' ? ', unread' : ', with files') : ''}
                </span>
                <Menu>
                  <MenuTrigger aria-label="Filter" title="Filter" className={cn(only !== 'all' && 'bg-muted')}>
                    <ListFilter />
                  </MenuTrigger>
                  <MenuContent>
                    <MenuGroup>
                    <MenuLabel>Show</MenuLabel>
                    {(
                      [
                        ['all', 'All mail'],
                        ['unread', 'Unread'],
                        ['files', 'With attachments'],
                      ] as [MailOnly, string][]
                    ).map(([id, label]) => (
                      <MenuItem key={id} onClick={() => go({ o: id, p: 0 })}>
                        <Check className={cn(only !== id && 'opacity-0')} />
                        {label}
                      </MenuItem>
                    ))}
                    </MenuGroup>
                  </MenuContent>
                </Menu>
                <Menu>
                  <MenuTrigger aria-label="Sort" title="Sort" className={cn(sort !== 'new' && 'bg-muted')}>
                    <ArrowDownUp />
                  </MenuTrigger>
                  <MenuContent>
                    <MenuGroup>
                    <MenuLabel>Sort by</MenuLabel>
                    {(
                      [
                        ['new', 'Newest first'],
                        ['old', 'Oldest first'],
                        ['unread', 'Unread first'],
                      ] as [MailSort, string][]
                    ).map(([id, label]) => (
                      <MenuItem key={id} onClick={() => go({ s: id, p: 0 })}>
                        <Check className={cn(sort !== id && 'opacity-0')} />
                        {label}
                      </MenuItem>
                    ))}
                    </MenuGroup>
                    {sort !== 'new' || only !== 'all' ? (
                      <>
                        <MenuSeparator />
                        <MenuItem onClick={() => go({ s: 'new', o: 'all', p: 0 })}>Reset</MenuItem>
                      </>
                    ) : null}
                  </MenuContent>
                </Menu>
                <Button size="icon" variant="ghost" aria-label="Refresh" title="Refresh" onClick={() => void refresh()}>
                  <RefreshCw className={cn(fetching && 'animate-spin')} />
                </Button>
              </>
            )}
          </div>

          <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {list.rows.map((r) => {
              const unread = r.unread > 0
              const name = r.direction === 'out' ? (r.to[0] ?? '') : who(r)
              const on = t === r.threadId
              const checked = picked.has(r.threadId)
              return (
                <li key={r.threadId} className="group relative border-b border-border last:border-b-0">
                  <button
                    type="button"
                    onClick={() => go({ t: r.threadId })}
                    aria-current={on ? 'true' : undefined}
                    className={cn(
                      'flex w-full cursor-pointer gap-3 p-3 pl-3.5 text-left transition-colors',
                      on ? 'bg-card shadow-[inset_3px_0_0_var(--foreground)]' : 'hover:bg-muted/60',
                    )}
                  >
                    <span className="size-9 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <span className={cn('min-w-0 flex-1 truncate text-sm', unread ? 'font-semibold' : 'font-medium')}>
                          {r.direction === 'out' ? `To ${name}` : name}
                          {r.count > 1 ? <span className="ml-1.5 font-mono text-xs font-normal text-muted-foreground">{r.count}</span> : null}
                        </span>
                        <Short ms={r.createdAt} className="shrink-0 font-mono text-xs text-muted-foreground" />
                      </span>
                      <span className={cn('mt-0.5 flex items-center gap-1.5 truncate text-sm', unread ? 'font-semibold' : '')}>
                        {unread ? (
                          <span className="size-2 shrink-0 rounded-full bg-brand-text">
                            <span className="sr-only">Unread</span>
                          </span>
                        ) : null}
                        <span className="truncate">{r.subject || '(no subject)'}</span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-1 text-[13px] text-muted-foreground">
                        {r.starred ? <Star className="size-3 shrink-0 fill-current" strokeWidth={1.75} /> : null}
                        {r.hasAttachments ? <Paperclip className="size-3 shrink-0" strokeWidth={1.75} /> : null}
                        <span className="truncate">{r.snippet}</span>
                      </span>
                    </span>
                  </button>
                  <span className="absolute top-3 left-3.5 size-9">
                    <Avatar name={name} out={r.direction === 'out'} className={cn('absolute inset-0 transition-opacity', checked || picked.size ? 'opacity-0' : 'group-hover:opacity-0')} />
                    <label
                      className={cn(
                        'absolute inset-0 grid cursor-pointer place-items-center rounded-full border border-input bg-card transition-opacity',
                        checked || picked.size ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100',
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setPicked((cur) => {
                            const next = new Set(cur)
                            if (e.target.checked) next.add(r.threadId)
                            else next.delete(r.threadId)
                            return next
                          })
                        }
                        aria-label={`Select ${r.subject || 'message'}`}
                        className="size-4 cursor-pointer accent-[var(--primary)]"
                      />
                    </label>
                  </span>
                </li>
              )
            })}
            {!list.rows.length ? (
              <li>
                <EmptyState
                  icon={Mail}
                  title={q || only !== 'all' ? 'No matches' : f === 'inbox' ? 'Nothing here yet' : `Nothing in ${f}`}
                  action={
                    q || only !== 'all' ? (
                      <Button size="sm" onClick={() => go({ q: '', o: 'all', p: 0 })}>
                        Clear {q ? 'search' : 'filter'}
                      </Button>
                    ) : undefined
                  }
                >
                  {f === 'inbox' && !q && only === 'all'
                    ? 'Mail sent to contact@, hello@, raditya@ or outreach@mail.radityaharya.com lands here.'
                    : undefined}
                </EmptyState>
              </li>
            ) : null}
          </ul>

          {p > 0 || list.more ? (
            <div className="flex items-center justify-between border-t border-border p-1.5 text-[13px]">
              <Button size="sm" variant="ghost" disabled={p === 0} onClick={() => go({ p: p - 1 })}>
                Newer
              </Button>
              <span className="text-muted-foreground">Page {p + 1}</span>
              <Button size="sm" variant="ghost" disabled={!list.more} onClick={() => go({ p: p + 1 })}>
                Older
              </Button>
            </div>
          ) : null}
        </section>

        <section className={cn('min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card md:flex', t ? 'flex' : 'hidden')}>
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
            <EmptyState icon={unreadTotal ? Mail : MailOpen} title={unreadTotal ? `${unreadTotal} unread` : 'All caught up'} className="m-auto">
              Pick a conversation to read it here.
            </EmptyState>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={picked.size === 1 ? 'Delete this conversation forever?' : `Delete ${picked.size} conversations forever?`}
        description="The messages and their attachments are removed for good."
        confirmLabel="Delete forever"
        danger
        onConfirm={() => {
          setDeleting(false)
          void bulk('delete')
        }}
      />
      <ComposeDialog seed={compose} onClose={() => setCompose(null)} />
    </div>
  )
}

/** Initials on a soft peach or lilac disc, chosen from the name so a sender always looks the same. Mail you sent is neutral. */
function Avatar({ name, out, className }: { name: string; out?: boolean; className?: string }) {
  let h = 0
  for (const c of name.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) | 0
  const letters = name.replace(/<.*>/, '').trim().split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?'
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold',
        out ? 'bg-muted text-muted-foreground' : h % 2 ? 'bg-peach text-[#16140F]' : 'bg-lilac text-[#16140F]',
        className,
      )}
    >
      {letters}
    </span>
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
  const [confirming, setConfirming] = useState(false)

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
        <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Loading the conversation" />
      </div>
    )
  }
  if (!messages.length) {
    return (
      <div className="m-auto text-center text-sm text-muted-foreground">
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
    onGone()
  }

  const replyTarget = who(inbound)
  const forward = () =>
    onCompose({
      subject: /^fwd?:/i.test(last.subject) ? last.subject : `Fwd: ${last.subject}`,
      text: `\n\n---------- Forwarded message ----------\nFrom: ${who(last)} <${last.fromAddr}>\nDate: ${long(last.createdAt)}\nSubject: ${last.subject}\n\n${last.text ?? ''}`,
    })
  const markUnread = () => done('unread')

  return (
    <>
      {/* On phones the reply bar is at the bottom, so this row keeps the triage actions and puts the rest in a menu. */}
      <div className="flex min-h-12 shrink-0 items-center gap-0.5 border-b border-border px-1.5 md:min-h-11 md:px-2">
        <Button size="icon" variant="ghost" className="md:hidden" aria-label="Back to the list" onClick={onBack}>
          <ArrowLeft />
        </Button>
        <Button size="sm" variant="ghost" className="max-md:hidden" onClick={() => onCompose(replySeed(last, false))}>
          <Reply /> Reply
        </Button>
        <Button size="icon" variant="ghost" className="max-md:hidden" aria-label="Reply all" title="Reply all" onClick={() => onCompose(replySeed(last, true))}>
          <ReplyAll />
        </Button>
        <Button size="icon" variant="ghost" className="max-md:hidden" aria-label="Forward" title="Forward" onClick={forward}>
          <Forward />
        </Button>
        <span className="flex-1" />
        <Button size="icon" variant="ghost" aria-label={starred ? 'Unstar' : 'Star'} title={starred ? 'Unstar' : 'Star'} onClick={() => onAct(ids, starred ? 'unstar' : 'star')}>
          <Star className={cn(starred && 'fill-current')} />
        </Button>
        <Button size="icon" variant="ghost" className="max-md:hidden" aria-label="Mark unread" title="Mark unread" onClick={markUnread}>
          <Mail />
        </Button>
        {folder === 'archive' || folder === 'spam' || folder === 'trash' ? (
          <Button size="sm" variant="ghost" className="max-md:size-11 max-md:px-0" onClick={() => done('inbox')}>
            <Undo2 /> <span className="max-md:sr-only">Move to inbox</span>
          </Button>
        ) : folder !== 'sent' ? (
          <Button size="icon" variant="ghost" aria-label="Archive" title="Archive" onClick={() => done('archive')}>
            <Archive />
          </Button>
        ) : null}
        {folder === 'inbox' ? (
          <Button size="icon" variant="ghost" className="max-md:hidden" aria-label="Report spam" title="Report spam" onClick={() => done('spam')}>
            <OctagonAlert />
          </Button>
        ) : null}
        {inTrash ? (
          <Button size="sm" variant="ghost" className="text-destructive-text hover:bg-destructive-soft" onClick={() => setConfirming(true)}>
            <Trash2 /> Delete forever
          </Button>
        ) : (
          <Button size="icon" variant="ghost" aria-label="Move to trash" title="Move to trash" onClick={() => done('trash')}>
            <Trash2 />
          </Button>
        )}
        <Menu>
          <MenuTrigger aria-label="More actions" className="md:hidden">
            <MoreHorizontal />
          </MenuTrigger>
          <MenuContent>
            <MenuItem onClick={() => onCompose(replySeed(last, true))}>
              <ReplyAll /> Reply all
            </MenuItem>
            <MenuItem onClick={forward}>
              <Forward /> Forward
            </MenuItem>
            <MenuItem onClick={markUnread}>
              <Mail /> Mark unread
            </MenuItem>
            {folder === 'inbox' ? (
              <>
                <MenuSeparator />
                <MenuItem onClick={() => done('spam')}>
                  <OctagonAlert /> Report spam
                </MenuItem>
              </>
            ) : null}
          </MenuContent>
        </Menu>
      </div>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete forever?"
        description="This conversation and its attachments are removed for good."
        confirmLabel="Delete forever"
        danger
        onConfirm={() => {
          setConfirming(false)
          done('delete')
        }}
      />

      <div className="min-h-0 flex-1 overflow-y-auto">
        <h2 className="type-title px-4 pt-5 [overflow-wrap:anywhere] sm:px-8 sm:pt-6">
          {(messages[0]!.subject || '(no subject)').replace(/^((re|fwd?)\s*:\s*)+/i, '')}
        </h2>
        <ol className="mt-1 flex flex-col">
          {messages.map((m, i) => (
            <Message key={m.id} m={m} first={i === 0} defaultOpen={i === messages.length - 1 || !m.read} />
          ))}
        </ol>
      </div>

      <button
        type="button"
        onClick={() => onCompose(replySeed(inbound, false))}
        className="flex h-14 w-full shrink-0 cursor-pointer items-center gap-3 border-t border-border px-4 text-left text-sm text-muted-foreground transition-colors hover:bg-panel hover:text-foreground sm:px-8"
      >
        <Reply className="size-4 shrink-0" strokeWidth={1.75} />
        <span className="truncate">Reply to {replyTarget}…</span>
      </button>
    </>
  )
}

function Message({ m, defaultOpen, first }: { m: MailMessage; defaultOpen: boolean; first: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  const [images, setImages] = useState(false)
  return (
    <li className={cn('px-4 py-4 sm:px-8 sm:py-5', !first && 'border-t border-border')}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-11 w-full cursor-pointer items-center gap-3 text-left">
        <Avatar name={who(m)} out={m.direction === 'out'} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 truncate text-sm font-semibold">{m.direction === 'out' ? 'You' : who(m)}</span>
            <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground max-sm:hidden">&lt;{m.fromAddr}&gt;</span>
          </span>
          <span className="mt-0.5 block text-xs [overflow-wrap:anywhere] text-muted-foreground sm:truncate">
            to {m.to.join(', ')}
            {m.cc.length ? ` · cc ${m.cc.join(', ')}` : ''} · <LocalTime ms={m.createdAt} format={{ dateStyle: 'medium', timeStyle: 'short' }} />
            {m.auth ? ` · ${m.auth}` : ''}
          </span>
        </span>
      </button>
      {open ? (
        <div className="mt-4 sm:pl-12">
          {m.html ? (
            <HtmlBody html={m.html} images={images} onLoadImages={() => setImages(true)} />
          ) : (
            <p className="max-w-[62ch] text-[15px] leading-7 break-words whitespace-pre-wrap">{m.text || '(empty message)'}</p>
          )}
          {m.attachments.length ? (
            <ul className="mt-4 flex flex-wrap gap-2">
              {m.attachments.map((a) => (
                <li key={a.n}>
                  <a
                    href={`/api/mail/att/${m.id}/${a.n}`}
                    download
                    className="flex items-center min-h-10 touch:min-h-11 gap-2 rounded-md border border-border bg-panel px-3 text-[13px] no-underline hover:bg-muted"
                  >
                    <Download className="size-3.5" strokeWidth={1.75} />
                    <span className="max-w-48 truncate">{a.filename}</span>
                    <span className="font-mono text-xs text-muted-foreground">{size(a.size)}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : (
        <p className="mt-2 truncate text-sm text-muted-foreground sm:pl-12">{m.text?.replace(/\s+/g, ' ').slice(0, 140)}</p>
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
        <p className="mb-3 flex flex-wrap items-center gap-x-2 rounded-md bg-muted px-3 py-2 text-[13px] text-muted-foreground">
          Remote images are blocked, so the sender can't tell you opened this.
          <button type="button" onClick={onLoadImages} className="cursor-pointer touch:min-h-11 font-medium text-foreground underline underline-offset-2">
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
