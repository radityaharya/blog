import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowUpRight, BookOpen, ChevronRight, CircleCheck, FileText, FolderGit2, Image as ImageIcon, Mail, MessageSquare, PencilLine, Plus, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { AdminPage, Ago, EmptyState, PageHeader, Section, Status } from '#/components/admin/kit'
import { VisitsChart } from '#/components/admin/visits-chart'
import { buttonVariants } from '#/components/ui/button'
import {
  adminDashboardQuery,
  adminInboxQuery,
  adminIntegrationsQuery,
  adminMailCountsQuery,
  adminMailListQuery,
  adminMcpQuery,
  adminNotifyQuery,
  adminPagesQuery,
  adminPostsQuery,
  adminVisitsQuery,
  settingsQuery,
} from '#/lib/queries'
import { cn } from '#/lib/utils'

export const Route = createFileRoute('/admin/')({
  // Posts and stats are the page; the rest fills in its own card, so one failing source cannot take the dashboard down.
  loader: ({ context: { queryClient } }) =>
    Promise.all([
      queryClient.ensureQueryData(adminDashboardQuery()),
      queryClient.ensureQueryData(adminPostsQuery()),
      queryClient.prefetchQuery(adminPagesQuery()),
      queryClient.prefetchQuery(adminInboxQuery()),
      queryClient.prefetchQuery(adminMailCountsQuery()),
      queryClient.prefetchQuery(adminMailListQuery('inbox', '', 0)),
      queryClient.prefetchQuery(adminVisitsQuery(7, false)),
      queryClient.prefetchQuery(settingsQuery()),
      queryClient.prefetchQuery(adminIntegrationsQuery()),
      queryClient.prefetchQuery(adminNotifyQuery()),
      queryClient.prefetchQuery(adminMcpQuery()),
    ]),
  head: () => ({ meta: [{ title: 'Dashboard · Admin' }] }),
  component: AdminDashboard,
})

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const rowClass = 'flex min-h-14 items-center gap-3 border-t border-border px-4 py-2.5 no-underline transition-colors hover:bg-muted/60 sm:px-5'
const moreClass = 'tap inline-flex items-center gap-1 text-[13px] text-muted-foreground no-underline hover:text-foreground'

interface Row {
  key: string
  icon: LucideIcon
  title: string
  detail: ReactNode
  at?: number
  link: (children: ReactNode, className: string) => ReactNode
}

function Rows({ rows }: { rows: Row[] }) {
  return (
    <ul>
      {rows.map(({ key, icon: Icon, title, detail, at, link }) => (
        <li key={key}>
          {link(
            <>
              <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-foreground">{title}</span>
                <span className="block truncate text-[13px] text-muted-foreground">{detail}</span>
              </span>
              {at ? <Ago ms={at} className="shrink-0 text-xs text-muted-foreground" /> : null}
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </>,
            rowClass,
          )}
        </li>
      ))}
    </ul>
  )
}

const toMail = (t?: string) => (children: ReactNode, className: string) => (
  <Link to="/admin/mail" search={{ f: 'inbox', t, q: '', s: 'new', o: 'all', p: 0 }} className={className}>
    {children}
  </Link>
)
const toReplies = (children: ReactNode, className: string) => (
  <Link to="/admin/inbox" className={className}>
    {children}
  </Link>
)
const toPost = (id: string) => (children: ReactNode, className: string) => (
  <Link to="/admin/posts/$id" params={{ id }} className={className}>
    {children}
  </Link>
)

function AdminDashboard() {
  const { data: stats } = useSuspenseQuery(adminDashboardQuery())
  const { data: posts } = useSuspenseQuery(adminPostsQuery())
  const { data: pages } = useQuery(adminPagesQuery())
  const { data: replies } = useQuery(adminInboxQuery())
  const { data: counts } = useQuery(adminMailCountsQuery())
  const { data: mail } = useQuery(adminMailListQuery('inbox', '', 0))

  const newReplies = replies?.filter((r) => !r.read) ?? []
  const unreadMail = counts?.unread.inbox ?? 0
  const firstUnread = mail?.rows.find((r) => r.unread)
  const drafts = posts.filter((p) => p.status === 'draft').sort((a, b) => b.updatedAt - a.updatedAt)

  const attention: Row[] = []
  if (unreadMail)
    attention.push({
      key: 'mail',
      icon: Mail,
      title: plural(unreadMail, 'unread email'),
      detail: firstUnread ? `${firstUnread.fromName || firstUnread.fromAddr}: ${firstUnread.subject || '(no subject)'}` : 'In your inbox',
      at: firstUnread?.createdAt,
      link: toMail(),
    })
  if (newReplies[0])
    attention.push({
      key: 'replies',
      icon: MessageSquare,
      title: plural(newReplies.length, 'new form reply', 'new form replies'),
      detail: `${newReplies[0].name || newReplies[0].email || 'Someone'}: ${newReplies[0].message ?? ''}`,
      at: newReplies[0].createdAt,
      link: toReplies,
    })
  for (const p of drafts.slice(0, 3))
    attention.push({ key: p.id, icon: PencilLine, title: p.title || 'Untitled post', detail: 'Draft post', at: p.updatedAt, link: toPost(p.id) })

  // Everything with a date, newest first. Items already listed above are left out.
  const activity: Row[] = [
    ...posts
      .filter((p) => p.status === 'published')
      .map((p) => ({ key: `p-${p.id}`, icon: FileText, title: p.title, detail: 'Post edited', at: p.updatedAt, link: toPost(p.id) })),
    ...(pages ?? []).map((p) => ({
      key: `g-${p.slug}`,
      icon: BookOpen,
      title: p.title,
      detail: 'Page edited',
      at: p.updatedAt,
      link: (children: ReactNode, className: string) => (
        <Link to="/admin/pages/$slug" params={{ slug: p.slug }} className={className}>
          {children}
        </Link>
      ),
    })),
    ...(replies ?? [])
      .filter((r) => r.read)
      .map((r) => ({ key: `r-${r.id}`, icon: MessageSquare, title: r.name || r.email || 'Someone', detail: 'Sent a form reply', at: r.createdAt, link: toReplies })),
    ...(mail?.rows ?? [])
      .filter((m) => !m.unread)
      .map((m) => ({
        key: `m-${m.threadId}`,
        icon: Mail,
        title: m.subject || '(no subject)',
        detail: m.direction === 'in' ? `Email from ${m.fromName || m.fromAddr}` : `Email to ${m.to[0] ?? ''}`,
        at: m.createdAt,
        link: toMail(m.threadId),
      })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, 6)

  const postBySlug = new Map(posts.map((p) => [p.slug, p]))

  return (
    <AdminPage>
      <PageHeader
        title="Dashboard"
        description="What needs you, and how the site is doing."
        actions={
          <>
            <Link to="/admin/posts/new" className={buttonVariants({ variant: 'primary' })}>
              <Plus /> New post
            </Link>
            <a href="/" target="_blank" rel="noopener noreferrer" className={buttonVariants({ className: 'max-sm:hidden' })}>
              View site <ArrowUpRight />
            </a>
          </>
        }
      />

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-5">
        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          <Section
            title="Needs attention"
            id="attention"
            flush
            action={
              drafts.length > 3 ? (
                <Link to="/admin/posts" className={moreClass}>
                  All {drafts.length} drafts
                </Link>
              ) : null
            }
          >
            {attention.length ? (
              <Rows rows={attention} />
            ) : (
              <EmptyState icon={CircleCheck} title="All caught up" className="border-t border-border py-10">
                No unread mail, no new replies and no drafts.
              </EmptyState>
            )}
          </Section>
          <VisitsCard />
          <Section title="Recent activity" id="activity" flush>
            {activity.length ? <Rows rows={activity} /> : <p className="border-t border-border px-5 py-8 text-center text-sm text-muted-foreground">Nothing yet.</p>}
          </Section>
        </div>

        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          <SiteStatus />
          <Section title="Content" id="content" flush>
            <dl className="grid grid-cols-2 border-t border-border [&>*:nth-child(-n+4)]:border-b [&>*:nth-child(odd)]:border-r">
              <Stat label="Published posts" value={stats.posts.published} icon={FileText} />
              <Stat label="Projects" value={stats.projects} icon={FolderGit2} />
              <Stat label="Pages" value={stats.pages} icon={BookOpen} />
              <Stat label="Media files" value={stats.media} icon={ImageIcon} />
              <Stat label="Post views" value={stats.views} />
              <Stat label="Post likes" value={stats.likes} />
            </dl>
          </Section>
          <Section
            title="Top posts"
            id="top-posts"
            description="By all-time views"
            flush
            action={
              <Link to="/admin/posts" className={moreClass}>
                All posts
              </Link>
            }
          >
            {stats.topPosts.length ? (
              <ol>
                {stats.topPosts.slice(0, 5).map((row) => {
                  const post = postBySlug.get(row.slug)
                  const body = (
                    <>
                      <span className="min-w-0 flex-1 truncate text-foreground">{row.title}</span>
                      <span className="shrink-0 font-mono text-xs text-muted-foreground">
                        {row.views.toLocaleString('en')}
                        <span className="sr-only"> views</span>
                      </span>
                    </>
                  )
                  const className = 'flex min-h-11 items-center gap-3 border-t border-border px-4 py-2 text-sm no-underline sm:px-5'
                  return (
                    <li key={row.slug}>
                      {post ? (
                        <Link to="/admin/posts/$id" params={{ id: post.id }} className={cn(className, 'transition-colors hover:bg-muted/60')}>
                          {body}
                        </Link>
                      ) : (
                        <div className={className}>{body}</div>
                      )}
                    </li>
                  )
                })}
              </ol>
            ) : (
              <p className="border-t border-border px-5 py-8 text-center text-sm text-muted-foreground">No published posts yet.</p>
            )}
          </Section>
        </div>
      </div>
    </AdminPage>
  )
}

function Stat({ label, value, icon: Icon }: { label: string; value: number; icon?: LucideIcon }) {
  return (
    <div className="flex flex-col-reverse border-border px-4 py-3 sm:px-5">
      <dt className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
        {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
        {label}
      </dt>
      <dd className="type-sub text-xl">{value.toLocaleString('en')}</dd>
    </div>
  )
}

function VisitsCard() {
  const { data } = useQuery(adminVisitsQuery(7, false))
  const { data: settings } = useQuery(settingsQuery())
  if (!data) return null
  return (
    <Section
      title="Visitors"
      id="visits"
      description={
        settings && !settings.trackingEnabled
          ? 'Tracking is off, so nothing new is recorded.'
          : `${plural(data.views, 'page view')} from ${plural(data.visitors, 'visitor')} in the last 7 days`
      }
      action={
        <Link to="/admin/visitors" className={moreClass}>
          Details
        </Link>
      }
    >
      <VisitsChart series={data.series} />
    </Section>
  )
}

function SiteStatus() {
  const { data: settings } = useQuery(settingsQuery())
  const { data: integrations } = useQuery(adminIntegrationsQuery())
  const { data: notify } = useQuery(adminNotifyQuery())
  const { data: mcp } = useQuery(adminMcpQuery())

  const settingsLink = (hash: string) => (children: ReactNode, className: string) => (
    <Link to="/admin/settings" hash={hash} search={{ connected: undefined, connect_error: undefined }} className={className}>
      {children}
    </Link>
  )
  const onOff = (on: boolean) => <Status tone={on ? 'on' : 'off'}>{on ? 'On' : 'Off'}</Status>
  const rows: { label: string; status: ReactNode; link: (children: ReactNode, className: string) => ReactNode }[] = []
  if (settings)
    rows.push(
      { label: 'Blog', status: onOff(settings.blogEnabled), link: settingsLink('features') },
      { label: 'Visitor tracking', status: onOff(settings.trackingEnabled), link: settingsLink('features') },
      { label: 'Live cursors', status: onOff(settings.cursorsEnabled), link: settingsLink('features') },
    )
  if (integrations) {
    const { github, spotify } = integrations
    const accounts = github.accounts.length
    rows.push(
      {
        label: 'GitHub',
        status: accounts ? <Status tone="on">{plural(accounts, 'account')}</Status> : github.usingEnvToken ? <Status tone="on">Token</Status> : <Status tone="off">Not connected</Status>,
        link: settingsLink('integrations'),
      },
      { label: 'Spotify', status: spotify.account ? <Status tone="on">Connected</Status> : <Status tone="off">Not connected</Status>, link: settingsLink('integrations') },
    )
  }
  if (notify) rows.push({ label: 'Reply emails', status: onOff(notify.enabled), link: toReplies })
  if (mcp)
    rows.push({
      label: 'MCP clients',
      status: <Status tone={mcp.clients.length ? 'on' : 'off'}>{mcp.clients.length || 'None'}</Status>,
      link: (children, className) => (
        <Link to="/admin/mcp" className={className}>
          {children}
        </Link>
      ),
    })
  if (!rows.length) return null
  return (
    <Section title="Site status" id="status" flush>
      <ul className="pb-2">
        {rows.map((r) => (
          <li key={r.label}>
            {r.link(
              <>
                <span className="min-w-0 flex-1 truncate">{r.label}</span>
                {r.status}
              </>,
              'flex min-h-9 items-center gap-3 px-4 text-sm text-foreground no-underline transition-colors hover:bg-muted/60 touch:min-h-11 sm:px-5',
            )}
          </li>
        ))}
      </ul>
    </Section>
  )
}
