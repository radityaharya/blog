import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  Copy,
  ExternalLink,
  FileText,
  MoreHorizontal,
  Pencil,
  Plus,
  Send,
  Star,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button, buttonVariants } from '#/components/ui/button'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '#/components/ui/menu'
import { SelectContent, SelectItem, SelectRoot, SelectTrigger, SelectValue } from '#/components/ui/select'
import { useToast } from '#/components/ui/toast'
import { ConfirmDialog } from '#/components/admin/confirm-dialog'
import { AdminPage, Ago, dangerItemClass, EmptyState, FilterChips, PageHeader, rowTitleClass, SearchField, Section, Status } from '#/components/admin/kit'
import { errorMessage } from '#/components/admin/utils'
import { adminDeletePost, adminSavePost } from '#/server/fns/posts'
import { adminPostQuery, adminPostsQuery, qk } from '#/lib/queries'
import type { PostEditable, PostStatus, PostSummary } from '#/lib/types'
import { cn, formatDate } from '#/lib/utils'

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
          className={dangerItemClass}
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
          post.status === 'published' ? `/blog/${post.slug}` : `/blog/${post.slug}?preview=1`, '_blank', 'noopener',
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
    <AdminPage>
      <PageHeader
        title="Posts"
        description="Everything you have written. Drafts stay private until you publish them."
        actions={
          <Link to="/admin/posts/new" className={buttonVariants({ variant: 'primary' })}>
            <Plus />
            New post
          </Link>
        }
      />

      {posts.length > 0 ? (
        <div className="mt-6 flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-4">
          <FilterChips
            label="Status"
            value={status}
            onChange={setStatus}
            options={[
              { value: 'all', label: 'All', count: counts.all },
              { value: 'published', label: 'Published', count: counts.published },
              { value: 'draft', label: 'Drafts', count: counts.draft },
            ]}
          />
          <div className="flex min-w-0 gap-2">
            <SearchField value={search} onChange={setSearch} label="Search posts" placeholder="Search title or tag" className="flex-1 md:w-60" />
            <div className="w-36 shrink-0">
              <SelectRoot value={sort} onValueChange={(v) => setSort((v as SortKey) ?? 'updated')} items={sortLabels}>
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
      ) : null}

      <Section flush className={posts.length ? 'mt-3' : 'mt-6'}>
        {posts.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No posts yet"
            action={
              <Link to="/admin/posts/new" className={buttonVariants()}>
                <Plus />
                Write the first one
              </Link>
            }
          >
            Drafts save by themselves while you type.
          </EmptyState>
        ) : filtered.length === 0 ? (
          <EmptyState
            title={status === 'draft' && !search ? 'No drafts' : 'No posts match'}
            action={
              <Button
                onClick={() => {
                  setSearch('')
                  setStatus('all')
                }}
              >
                Show all posts
              </Button>
            }
          >
            {search ? `Nothing found for “${search.trim()}”.` : null}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-border">
            {filtered.map((post) => {
              const pending = patchMutation.isPending && patchMutation.variables?.post.id === post.id
              const live = post.status === 'published'
              return (
                <li
                  key={post.id}
                  onMouseEnter={() => void queryClient.prefetchQuery(adminPostQuery(post.id))}
                  className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-2 py-2 pr-2 pl-1.5 transition-colors hover:bg-muted/50 touch:grid-cols-[2.75rem_minmax(0,1fr)_auto] sm:gap-x-3 sm:pr-3 sm:pl-3 md:grid-cols-[2.25rem_minmax(0,1fr)_6.5rem_6.5rem_auto]"
                >
                  <button
                    type="button"
                    aria-label={`Feature ${post.title}`}
                    aria-pressed={post.featured}
                    title={post.featured ? 'Featured. Click to remove.' : 'Feature this post'}
                    disabled={pending}
                    onClick={() => patchMutation.mutate({ post, patch: { featured: !post.featured } })}
                    className={cn(
                      'pressable grid size-9 cursor-pointer place-items-center rounded-md hover:bg-muted disabled:opacity-60 touch:size-11',
                      post.featured ? 'text-foreground' : 'text-input hover:text-foreground',
                    )}
                  >
                    <Star className={cn('size-4', post.featured && 'fill-current')} aria-hidden="true" />
                  </button>
                  <div className="relative min-w-0 py-1">
                    <Link
                      to="/admin/posts/$id"
                      params={{ id: post.id }}
                      onFocus={() => void queryClient.prefetchQuery(adminPostQuery(post.id))}
                      className={cn(rowTitleClass, 'line-clamp-2 md:line-clamp-1')}
                      title={post.title}
                    >
                      {post.title || 'Untitled post'}
                    </Link>
                    <p className="mt-0.5 flex min-w-0 items-center gap-2 text-[13px] text-muted-foreground">
                      <Status tone={live ? 'on' : 'wait'} className="md:hidden">
                        {live ? 'Published' : 'Draft'}
                      </Status>
                      <Ago ms={post.updatedAt} className="md:hidden" />
                      <span className="truncate max-md:hidden">
                        /blog/{post.slug}
                        {post.tags.length ? ` · ${post.tags.map((t) => t.name).join(', ')}` : ''}
                      </span>
                    </p>
                  </div>
                  <Status tone={live ? 'on' : 'wait'} className="max-md:hidden">
                    {live ? 'Published' : 'Draft'}
                  </Status>
                  <span className="text-right text-[13px] text-muted-foreground max-md:hidden">
                    {sort === 'published' ? formatDate(post.publishedAt) : <Ago ms={post.updatedAt} />}
                  </span>
                  <RowActions post={post} {...actionsFor(post, pending)} />
                </li>
              )
            })}
          </ul>
        )}
      </Section>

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
    </AdminPage>
  )
}
