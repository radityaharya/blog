import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import {
  ArrowUpRight,
  BookOpen,
  Eye,
  FilePlus2,
  FileText,
  FolderGit2,
  Heart,
  Image as ImageIcon,
  PencilLine,
  Settings,
  Sparkles,
} from 'lucide-react'
import { Sticker } from '#/components/sticker'
import { Badge } from '#/components/ui/badge'
import { buttonVariants } from '#/components/ui/button'
import { adminDashboardQuery, adminPostsQuery } from '#/lib/queries'
import { compact, timeAgo } from '#/lib/utils'

export const Route = createFileRoute('/admin/')({
  loader: ({ context: { queryClient } }) =>
    Promise.all([
      queryClient.ensureQueryData(adminDashboardQuery()),
      queryClient.ensureQueryData(adminPostsQuery()),
    ]),
  head: () => ({ meta: [{ title: 'Dashboard · Admin' }] }),
  component: AdminDashboard,
})

const quickLinks = [
  { to: '/admin/posts/new', label: 'Write a post', icon: FilePlus2 },
  { to: '/admin/pages', label: 'Edit pages', icon: BookOpen },
  { to: '/admin/projects', label: 'Curate projects', icon: FolderGit2 },
  { to: '/admin/media', label: 'Media library', icon: ImageIcon },
  { to: '/admin/settings', label: 'Site settings', icon: Settings },
] as const

function AdminDashboard() {
  const { data: stats } = useSuspenseQuery(adminDashboardQuery())
  const { data: posts } = useSuspenseQuery(adminPostsQuery())
  const postBySlug = new Map(posts.map((p) => [p.slug, p]))
  const drafts = posts
    .filter((p) => p.status === 'draft')
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 4)

  const tiles = [
    {
      label: 'Published',
      value: stats.posts.published,
      note: 'live on the site',
      bg: 'bg-green',
      icon: FileText,
    },
    {
      label: 'Drafts',
      value: stats.posts.draft,
      note: 'waiting to ship',
      bg: 'bg-yellow',
      icon: PencilLine,
    },
    {
      label: 'Views',
      value: compact(stats.views),
      title: stats.views.toLocaleString('en'),
      note: 'all-time reads',
      bg: 'bg-cyan',
      icon: Eye,
    },
    {
      label: 'Likes',
      value: compact(stats.likes),
      title: stats.likes.toLocaleString('en'),
      note: 'reader hearts',
      bg: 'bg-pink',
      icon: Heart,
    },
    {
      label: 'Media',
      value: stats.media,
      note: 'files in R2',
      bg: 'bg-violet',
      icon: ImageIcon,
    },
  ]

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-bold text-accent-text">Hello again</p>
          <h1 className="mt-1 font-display text-3xl leading-none sm:text-4xl">Dashboard</h1>
          <p className="mt-3 max-w-md text-sm text-text-2">
            Everything on your site at a glance. Jump back into writing or tidy things up.
          </p>
        </div>
        <Sticker name="mascot-reading" tilt={5} className="hidden w-28 shrink-0 sm:block" />
      </div>

      <section aria-label="Site stats" className="mt-7 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map((tile) => {
          const Icon = tile.icon
          return (
            <div key={tile.label} title={tile.title} className={`tile ${tile.bg} flex flex-col gap-2 rounded-lg p-4`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-black text-ink/80">{tile.label}</span>
                <Icon className="size-4 shrink-0 text-ink/70" aria-hidden="true" />
              </div>
              <span className="font-mono text-3xl leading-none font-bold">{tile.value}</span>
              <span className="text-xs font-bold text-ink/70">{tile.note}</span>
            </div>
          )
        })}
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <section className="overflow-hidden rounded-lg border-2 border-line bg-surface shadow-pop-2">
          <div className="flex items-center justify-between gap-3 border-b-2 border-line bg-surface-2 px-4 py-3">
            <div>
              <h2 className="text-base font-black leading-tight">Top posts</h2>
              <p className="text-xs font-bold text-text-3">Ranked by views</p>
            </div>
            <Link
              to="/admin/posts"
              className="inline-flex items-center gap-1 text-xs font-black text-text-2 no-underline hover:text-text hover:underline"
            >
              All posts
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
          {stats.topPosts.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
              <Sticker name="mascot-writing" className="w-28" />
              <p className="text-sm font-bold text-text-2">No published posts yet.</p>
              <Link to="/admin/posts/new" className={buttonVariants({ variant: 'primary', size: 'sm' })}>
                <FilePlus2 />
                Start a post
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full table-fixed border-collapse text-sm">
                <thead>
                  <tr className="border-b-2 border-border bg-surface text-left font-mono text-[11px] font-bold text-text-3">
                    <th scope="col" className="w-10 px-4 py-2 font-bold">#</th>
                    <th scope="col" className="px-2 py-2 font-bold">Post</th>
                    <th scope="col" className="w-20 px-2 py-2 text-right font-bold">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="size-3" aria-hidden="true" /> Views
                      </span>
                    </th>
                    <th scope="col" className="w-20 px-4 py-2 text-right font-bold">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="size-3" aria-hidden="true" /> Likes
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {stats.topPosts.map((row, i) => {
                    const post = postBySlug.get(row.slug)
                    return (
                      <tr key={row.slug} className="border-b-2 border-border last:border-b-0 hover:bg-surface-2">
                        <td className="px-4 py-3 font-mono text-xs font-bold text-text-3">{i + 1}</td>
                        <td className="px-2 py-3">
                          {post ? (
                            <Link
                              to="/admin/posts/$id"
                              params={{ id: post.id }}
                              className="block truncate font-black text-text no-underline hover:underline hover:decoration-accent hover:decoration-2 hover:underline-offset-2"
                              title={row.title}
                            >
                              {row.title}
                            </Link>
                          ) : (
                            <span className="block truncate font-black" title={row.title}>
                              {row.title}
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-3 text-right font-mono text-xs font-bold">
                          {row.views.toLocaleString('en')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-bold">
                          {row.likes.toLocaleString('en')}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="flex flex-col gap-6">
          <section className="overflow-hidden rounded-lg border-2 border-line bg-surface shadow-pop-2">
            <div className="flex items-center justify-between gap-3 border-b-2 border-line bg-surface-2 px-4 py-3">
              <h2 className="text-base font-black leading-tight">Recent drafts</h2>
              <Badge tone="yellow">{stats.posts.draft}</Badge>
            </div>
            {drafts.length === 0 ? (
              <div className="flex items-center gap-3 px-4 py-5">
                <Sticker name="mascot-sleeping" className="w-16 shrink-0" />
                <div>
                  <p className="text-sm font-black">Nothing in the drawer</p>
                  <p className="text-xs text-text-2">All caught up — start a draft when inspiration hits.</p>
                </div>
              </div>
            ) : (
              <ul className="divide-y-2 divide-border">
                {drafts.map((post) => (
                  <li key={post.id}>
                    <Link
                      to="/admin/posts/$id"
                      params={{ id: post.id }}
                      className="flex items-center justify-between gap-3 px-4 py-3 no-underline transition-colors hover:bg-surface-2"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-black text-text">{post.title}</span>
                        <span className="mt-0.5 block font-mono text-[11px] font-bold text-text-3">
                          Edited {timeAgo(post.updatedAt)}
                        </span>
                      </span>
                      <PencilLine className="size-4 shrink-0 text-text-3" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-lg border-2 border-line bg-surface p-4 shadow-pop-2">
            <h2 className="flex items-center gap-1.5 text-base font-black leading-tight">
              <Sparkles className="size-4 text-accent-text" aria-hidden="true" />
              Quick links
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {quickLinks.map((l) => {
                const Icon = l.icon
                return (
                  <a
                    key={l.to}
                    href={l.to}
                    className="pressable flex items-center gap-2 rounded-md border-2 border-line bg-surface px-3 py-2.5 text-sm font-black text-text no-underline shadow-pop-1 hover:bg-accent-soft"
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{l.label}</span>
                  </a>
                )
              })}
              <a
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                className="pressable flex items-center gap-2 rounded-md border-2 border-line bg-surface px-3 py-2.5 text-sm font-black text-text no-underline shadow-pop-1 hover:bg-accent-soft"
              >
                <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">View site</span>
              </a>
            </div>
            <p className="mt-4 border-t-2 border-border pt-3 font-mono text-[11px] font-bold text-text-3">
              Shortcuts: <span className="text-text-2">g d</span> dashboard ·{' '}
              <span className="text-text-2">g p</span> posts · <span className="text-text-2">g m</span> media ·{' '}
              <span className="text-text-2">n</span> new post · <span className="text-text-2">⌘K</span> jump
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
