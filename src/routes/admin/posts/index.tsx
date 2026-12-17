import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  Copy,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Send,
  Star,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Sticker } from '#/components/sticker'
import { Badge } from '#/components/ui/badge'
import { Button, buttonVariants } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '#/components/ui/menu'
import { SelectContent, SelectItem, SelectRoot, SelectTrigger, SelectValue } from '#/components/ui/select'
import { TabsList, TabsRoot, TabsTab } from '#/components/ui/tabs'
import { useToast } from '#/components/ui/toast'
import { ConfirmDialog } from '#/components/admin/confirm-dialog'
import { errorMessage } from '#/components/admin/utils'
import { adminDeletePost, adminSavePost } from '#/server/fns/posts'
import { adminPostQuery, adminPostsQuery, qk } from '#/lib/queries'
import type { PostEditable, PostStatus, PostSummary } from '#/lib/types'
import { cn, formatDate, timeAgo } from '#/lib/utils'

export const Route = createFileRoute('/admin/posts/')({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(adminPostsQuery()),
  head: () => ({ meta: [{ title: 'Posts · Admin' }] }),
  component: AdminPosts,
})

type StatusFilter = 'all' | 'published' | 'draft'
type SortKey = 'updated' | 'published' | 'title'

const sortLabels: Record<SortKey, string> = {
  updated: 'Last updated',
  published: 'Published date',
  title: 'Title A–Z',
}

interface RowActionsProps {
  post: PostSummary
  pending: boolean
  duplicatePending: boolean
  onEdit: () => void
  onView: () => void
  onDuplicate: () => void
  onToggleStatus: () => void
  onDelete: () => void
}

function RowActions({
  post,
  pending,
  duplicatePending,
  onEdit,
  onView,
  onDuplicate,
  onToggleStatus,
  onDelete,
}: RowActionsProps) {
  return (
    <Menu>
      <MenuTrigger aria-label={`Actions for ${post.title}`}>
        <MoreHorizontal />
      </MenuTrigger>
      <MenuContent>
        <MenuItem onClick={onEdit}>
          <Pencil />
          Edit
        </MenuItem>
        <MenuItem onClick={onView}>
          <ExternalLink />
          {post.status === 'published' ? 'View' : 'Preview draft'}
        </MenuItem>
        <MenuItem disabled={duplicatePending} onClick={onDuplicate}>
          <Copy />
          Duplicate
        </MenuItem>
        <MenuItem disabled={pending} onClick={onToggleStatus}>
          {post.status === 'published' ? <Undo2 /> : <Send />}
          {post.status === 'published' ? 'Unpublish' : 'Publish'}
        </MenuItem>
        <MenuSeparator />
        <MenuItem
          onClick={onDelete}
          className="text-danger data-[highlighted]:bg-red data-[highlighted]:text-ink"
        >
          <Trash2 />
          Delete
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}

function AdminPosts() {
  const { data: posts } = useSuspenseQuery(adminPostsQuery())
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()

  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [sort, setSort] = useState<SortKey>('updated')
  const [deleteTarget, setDeleteTarget] = useState<PostSummary | null>(null)

  const counts = useMemo(
    () => ({
      all: posts.length,
      published: posts.filter((p) => p.status === 'published').length,
      draft: posts.filter((p) => p.status === 'draft').length,
    }),
    [posts],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = posts.filter((p) => {
      if (status !== 'all' && p.status !== status) return false
      if (!q) return true
      const hay = `${p.title} ${p.slug} ${p.excerpt ?? ''} ${p.tags.map((t) => t.name).join(' ')}`.toLowerCase()
      return hay.includes(q)
    })
    return list.sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title)
      if (sort === 'published') return (b.publishedAt ?? 0) - (a.publishedAt ?? 0)
      return b.updatedAt - a.updatedAt
    })
  }, [posts, search, status, sort])

  const patchMutation = useMutation({
    mutationFn: async ({
      post,
      patch,
    }: {
      post: PostSummary
      patch: Partial<PostEditable>
      message?: string
    }) => {
      const full = await queryClient.fetchQuery(adminPostQuery(post.id))
      return adminSavePost({
        data: {
          id: full.id,
          slug: full.slug,
          title: full.title,
          excerpt: full.excerpt,
          body: full.body,
          coverKey: full.coverKey,
          status: full.status,
          featured: full.featured,
          seoTitle: full.seoTitle,
          seoDescription: full.seoDescription,
          publishedAt: full.publishedAt,
          tags: full.tags,
          ...patch,
        },
      })
    },
    onMutate: async ({ post, patch }) => {
      await queryClient.cancelQueries({ queryKey: adminPostsQuery().queryKey })
      const prev = queryClient.getQueryData<PostSummary[]>(adminPostsQuery().queryKey)
      queryClient.setQueryData<PostSummary[]>(adminPostsQuery().queryKey, (old) =>
        old?.map((p) =>
          p.id === post.id
            ? {
                ...p,
                ...(patch.status ? { status: patch.status } : {}),
                ...(patch.featured !== undefined ? { featured: patch.featured } : {}),
                ...(patch.status === 'published' && patch.publishedAt ? { publishedAt: patch.publishedAt } : {}),
                updatedAt: Date.now(),
              }
            : p,
        ),
      )
      return { prev }
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(adminPostsQuery().queryKey, ctx.prev)
      toast.error('Could not update post', errorMessage(err))
    },
    onSuccess: (_res, vars) => {
      if (vars.message) toast.success(vars.message)
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminDeletePost({ data: { id } }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: adminPostsQuery().queryKey })
      const prev = queryClient.getQueryData<PostSummary[]>(adminPostsQuery().queryKey)
      queryClient.setQueryData<PostSummary[]>(adminPostsQuery().queryKey, (old) => old?.filter((p) => p.id !== id))
      return { prev }
    },
    onError: (err, _id, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(adminPostsQuery().queryKey, ctx.prev)
      toast.error('Could not delete post', errorMessage(err))
    },
    onSuccess: () => toast.success('Post deleted'),
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
    },
  })

  const duplicateMutation = useMutation({
    mutationFn: async (post: PostSummary) => {
      const full = await queryClient.fetchQuery(adminPostQuery(post.id))
      return adminSavePost({
        data: {
          title: `${full.title} (copy)`,
          slug: `${full.slug}-copy`,
          excerpt: full.excerpt,
          body: full.body,
          coverKey: full.coverKey,
          status: 'draft',
          featured: false,
          seoTitle: full.seoTitle,
          seoDescription: full.seoDescription,
          publishedAt: null,
          tags: full.tags,
        },
      })
    },
    onSuccess: async (res) => {
      toast.success('Draft duplicated', 'Opening the new copy…')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
      navigate({ to: '/admin/posts/$id', params: { id: res.id } })
    },
    onError: (err) => toast.error('Could not duplicate post', errorMessage(err)),
  })

  function actionsFor(post: PostSummary, pending: boolean) {
    return {
      pending,
      duplicatePending: duplicateMutation.isPending,
      onEdit: () => navigate({ to: '/admin/posts/$id', params: { id: post.id } }),
      onView: () =>
        window.open(
          post.status === 'published' ? `/blog/${post.slug}` : `/blog/${post.slug}?preview=1`,
          '_blank',
          'noopener',
        ),
      onDuplicate: () => duplicateMutation.mutate(post),
      onToggleStatus: () =>
        post.status === 'published'
          ? patchMutation.mutate({
              post,
              patch: { status: 'draft' as PostStatus },
              message: `Moved “${post.title}” to drafts`,
            })
          : patchMutation.mutate({
              post,
              patch: { status: 'published' as PostStatus, publishedAt: post.publishedAt ?? Date.now() },
              message: `Published “${post.title}”`,
            }),
      onDelete: () => setDeleteTarget(post),
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await deleteMutation.mutateAsync(deleteTarget.id)
      setDeleteTarget(null)
    } catch {
      // handled by mutation onError
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl leading-none sm:text-4xl">Posts</h1>
          <p className="mt-2 text-sm text-text-2">
            {counts.all} {counts.all === 1 ? 'post' : 'posts'} · {counts.published} published · {counts.draft}{' '}
            {counts.draft === 1 ? 'draft' : 'drafts'}
          </p>
        </div>
        <Link to="/admin/posts/new" className={buttonVariants({ variant: 'primary', size: 'md' })}>
          <Plus />
          New post
        </Link>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2.5">
        <TabsRoot
          value={status}
          onValueChange={(v) => setStatus((v as StatusFilter) ?? 'all')}
          aria-label="Filter posts by status"
        >
          <TabsList>
            <TabsTab value="all">
              All <span className="font-mono text-[11px] opacity-70">{counts.all}</span>
            </TabsTab>
            <TabsTab value="published">
              Published <span className="font-mono text-[11px] opacity-70">{counts.published}</span>
            </TabsTab>
            <TabsTab value="draft">
              Drafts <span className="font-mono text-[11px] opacity-70">{counts.draft}</span>
            </TabsTab>
          </TabsList>
        </TabsRoot>

        <div className="ml-auto flex flex-1 flex-wrap items-center justify-end gap-2 sm:flex-nowrap">
          <div className="relative min-w-0 flex-1 sm:w-60 sm:flex-none">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-3"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, slug, tag…"
              aria-label="Search posts"
              className="h-9 pr-8 pl-9"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-sm text-text-3 hover:bg-surface-2 hover:text-text"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
          <div className="w-40 shrink-0">
            <SelectRoot
              value={sort}
              onValueChange={(v) => setSort((v as SortKey) ?? 'updated')}
              items={sortLabels}
            >
              <SelectTrigger className="h-9" aria-label="Sort posts">
                <SelectValue>{(v) => sortLabels[(v as SortKey) ?? 'updated']}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(sortLabels) as SortKey[]).map((k) => (
                  <SelectItem key={k} value={k}>
                    {sortLabels[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </SelectRoot>
          </div>
        </div>
      </div>

      <section className="mt-4 overflow-hidden rounded-lg border-2 border-line bg-surface shadow-pop-2">
        {posts.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
            <Sticker name="mascot-writing" className="w-36" />
            <h2 className="text-lg font-black">No posts yet</h2>
            <p className="max-w-sm text-sm text-text-2">
              Write the first one — drafts save automatically while you type.
            </p>
            <Link to="/admin/posts/new" className={buttonVariants({ variant: 'primary', size: 'md' })}>
              <Plus />
              New post
            </Link>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
            <Sticker name="mascot-confused" className="w-28" />
            <h2 className="text-base font-black">Nothing matches those filters</h2>
            <p className="text-sm text-text-2">Try a different search or status.</p>
            <Button
              variant="default"
              size="sm"
              onClick={() => {
                setSearch('')
                setStatus('all')
              }}
            >
              Clear filters
            </Button>
          </div>
        ) : (
          <>
            <ul className="divide-y-2 divide-border sm:hidden">
              {filtered.map((post) => {
                const pending = patchMutation.isPending && patchMutation.variables?.post.id === post.id
                return (
                  <li
                    key={post.id}
                    className="p-3"
                    onMouseEnter={() => void queryClient.prefetchQuery(adminPostQuery(post.id))}
                  >
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        aria-label={post.featured ? `Unfeature ${post.title}` : `Feature ${post.title}`}
                        aria-pressed={post.featured}
                        disabled={pending}
                        onClick={() => patchMutation.mutate({ post, patch: { featured: !post.featured } })}
                        className={cn(
                          'pressable grid size-8 shrink-0 cursor-pointer place-items-center rounded-md border-2 border-line shadow-pop-1 disabled:opacity-60',
                          post.featured
                            ? 'bg-yellow text-ink'
                            : 'bg-surface text-text-3 hover:bg-surface-2 hover:text-text',
                        )}
                      >
                        <Star className={cn('size-4', post.featured && 'fill-current')} aria-hidden="true" />
                      </button>
                      <div className="min-w-0 flex-1">
                        <Link
                          to="/admin/posts/$id"
                          params={{ id: post.id }}
                          onFocus={() => void queryClient.prefetchQuery(adminPostQuery(post.id))}
                          className="line-clamp-2 text-sm leading-snug font-black text-text no-underline hover:underline"
                        >
                          {post.title}
                        </Link>
                        <p className="mt-0.5 truncate font-mono text-[11px] font-medium text-text-3">
                          /blog/{post.slug}
                        </p>
                      </div>
                      <RowActions post={post} {...actionsFor(post, pending)} />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 pl-10">
                      <Badge tone={post.status === 'published' ? 'green' : 'yellow'}>
                        {post.status === 'published' ? 'Published' : 'Draft'}
                      </Badge>
                      <span className="font-mono text-[11px] font-bold text-text-3">
                        {post.publishedAt ? formatDate(post.publishedAt) : 'No publish date'} ·{' '}
                        {timeAgo(post.updatedAt)}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-line bg-surface-2 text-left font-mono text-[11px] font-bold text-text-3">
                  <th scope="col" className="w-11 px-3 py-2.5 font-bold">
                    <span className="sr-only">Featured</span>
                  </th>
                  <th scope="col" className="px-2 py-2.5 font-bold">Title</th>
                  <th scope="col" className="px-3 py-2.5 font-bold">Status</th>
                  <th scope="col" className="hidden px-3 py-2.5 font-bold xl:table-cell">Tags</th>
                  <th scope="col" className="hidden px-3 py-2.5 font-bold sm:table-cell">Published</th>
                  <th scope="col" className="hidden px-3 py-2.5 font-bold lg:table-cell">Updated</th>
                  <th scope="col" className="w-12 px-3 py-2.5 text-right font-bold">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((post) => {
                  const pending = patchMutation.isPending && patchMutation.variables?.post.id === post.id
                  return (
                    <tr
                      key={post.id}
                      onMouseEnter={() => void queryClient.prefetchQuery(adminPostQuery(post.id))}
                      className="border-b-2 border-border transition-colors last:border-b-0 hover:bg-surface-2"
                    >
                      <td className="px-3 py-2.5 align-middle">
                        <button
                          type="button"
                          aria-label={post.featured ? `Unfeature ${post.title}` : `Feature ${post.title}`}
                          aria-pressed={post.featured}
                          title={post.featured ? 'Featured — click to unfeature' : 'Feature this post'}
                          disabled={pending}
                          onClick={() =>
                            patchMutation.mutate({
                              post,
                              patch: { featured: !post.featured },
                            })
                          }
                          className={cn(
                            'pressable grid size-8 cursor-pointer place-items-center rounded-md border-2 border-line shadow-pop-1 disabled:opacity-60',
                            post.featured
                              ? 'bg-yellow text-ink'
                              : 'bg-surface text-text-3 hover:bg-surface-2 hover:text-text',
                          )}
                        >
                          <Star className={cn('size-4', post.featured && 'fill-current')} aria-hidden="true" />
                        </button>
                      </td>
                      <td className="px-2 py-2.5">
                        <Link
                          to="/admin/posts/$id"
                          params={{ id: post.id }}
                          onFocus={() => void queryClient.prefetchQuery(adminPostQuery(post.id))}
                          className="line-clamp-1 font-black text-text no-underline hover:underline hover:decoration-accent hover:decoration-2 hover:underline-offset-2"
                          title={post.title}
                        >
                          {post.title}
                        </Link>
                        <span className="mt-0.5 block truncate font-mono text-[11px] font-medium text-text-3">
                          /blog/{post.slug}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 align-middle">
                        <Badge tone={post.status === 'published' ? 'green' : 'yellow'}>
                          {post.status === 'published' ? 'Published' : 'Draft'}
                        </Badge>
                      </td>
                      <td className="hidden px-3 py-2.5 align-middle whitespace-nowrap xl:table-cell">
                        <div className="flex items-center gap-1 whitespace-nowrap">
                          {post.tags.slice(0, 1).map((t) => (
                            <Badge key={t.slug} tone="neutral" className="font-bold">
                              {t.name}
                            </Badge>
                          ))}
                          {post.tags.length > 1 ? (
                            <span className="font-mono text-[11px] font-bold text-text-3">
                              +{post.tags.length - 1}
                            </span>
                          ) : null}
                          {post.tags.length === 0 ? (
                            <span className="text-xs text-text-3">—</span>
                          ) : null}
                        </div>
                      </td>
                      <td className="hidden px-3 py-2.5 align-middle font-mono text-xs font-bold text-text-2 whitespace-nowrap sm:table-cell">
                        {post.publishedAt ? formatDate(post.publishedAt) : '—'}
                      </td>
                      <td className="hidden px-3 py-2.5 align-middle font-mono text-xs font-medium text-text-3 whitespace-nowrap lg:table-cell">
                        {timeAgo(post.updatedAt)}
                      </td>
                      <td className="px-3 py-2.5 text-right align-middle">
                        <RowActions post={post} {...actionsFor(post, pending)} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </section>
      {posts.length > 0 ? (
        <p className="mt-3 font-mono text-[11px] font-bold text-text-3">
          Showing {filtered.length} of {posts.length} posts
        </p>
      ) : null}

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeleteTarget(null)
        }}
        title="Delete this post?"
        description={
          deleteTarget ? (
            <>
              “{deleteTarget.title}” will be removed permanently along with its revisions. This can&rsquo;t be
              undone.
            </>
          ) : null
        }
        confirmLabel="Delete post"
        danger
        pending={deleteMutation.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}
