import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '#/components/admin/confirm-dialog'
import { errorMessage } from '#/components/admin/utils'
import { Sticker } from '#/components/sticker'
import { buttonVariants } from '#/components/ui/button'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '#/components/ui/menu'
import { Switch } from '#/components/ui/switch'
import { useToast } from '#/components/ui/toast'
import { adminPageQuery, adminPagesQuery, pageQuery, qk } from '#/lib/queries'
import type { Page } from '#/lib/types'
import { timeAgo } from '#/lib/utils'
import { adminDeletePage, adminSavePage } from '#/server/fns/site'

export const Route = createFileRoute('/admin/pages/')({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(adminPagesQuery()),
  head: () => ({ meta: [{ title: 'Pages · Admin' }] }),
  component: AdminPages,
})

function AdminPages() {
  const { data: pages } = useSuspenseQuery(adminPagesQuery())
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const [deleteTarget, setDeleteTarget] = useState<Page | null>(null)

  const navCount = pages.filter((p) => p.showInNav).length

  function patchPageCaches(orderBySlug: Map<string, number>, updatedAt: number) {
    const updater = (old: Page | undefined) => {
      if (!old) return old
      const order = orderBySlug.get(old.slug)
      return order === undefined || order === old.navOrder ? old : { ...old, navOrder: order, updatedAt }
    }
    queryClient.setQueriesData<Page>({ queryKey: [...qk.admin, 'page'] }, updater)
    queryClient.setQueriesData<Page>({ queryKey: [...qk.content, 'page'] }, updater)
  }

  const patchMutation = useMutation({
    mutationFn: async ({
      page,
      patch,
    }: {
      page: Page
      patch: Partial<Pick<Page, 'showInNav' | 'navOrder'>>
    }) => {
      const next = { ...page, ...patch }
      await adminSavePage({
        data: {
          originalSlug: next.slug,
          slug: next.slug,
          title: next.title,
          body: next.body,
          seoDescription: next.seoDescription,
          showInNav: next.showInNav,
          navOrder: next.navOrder,
        },
      })
    },
    onMutate: async ({ page, patch }) => {
      await queryClient.cancelQueries({ queryKey: adminPagesQuery().queryKey })
      const prev = queryClient.getQueryData<Page[]>(adminPagesQuery().queryKey)
      const prevAdminPage = queryClient.getQueryData<Page>(adminPageQuery(page.slug).queryKey)
      const prevContentPage = queryClient.getQueryData<Page>(pageQuery(page.slug).queryKey)
      const updatedAt = Date.now()
      queryClient.setQueryData<Page[]>(adminPagesQuery().queryKey, (old) =>
        old?.map((p) => (p.slug === page.slug ? { ...p, ...patch, updatedAt } : p)),
      )
      queryClient.setQueryData<Page>(adminPageQuery(page.slug).queryKey, (old) =>
        old ? { ...old, ...patch, updatedAt } : old,
      )
      queryClient.setQueryData<Page>(pageQuery(page.slug).queryKey, (old) =>
        old ? { ...old, ...patch, updatedAt } : old,
      )
      return { prev, prevAdminPage, prevContentPage, slug: page.slug }
    },
    onError: (err, _vars, ctx) => {
      if (!ctx) return
      if (ctx.prev) queryClient.setQueryData(adminPagesQuery().queryKey, ctx.prev)
      if (ctx.prevAdminPage !== undefined) {
        queryClient.setQueryData(adminPageQuery(ctx.slug).queryKey, ctx.prevAdminPage)
      }
      if (ctx.prevContentPage !== undefined) {
        queryClient.setQueryData(pageQuery(ctx.slug).queryKey, ctx.prevContentPage)
      }
      toast.error('Could not update page', errorMessage(err))
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
    },
  })

  const reorderMutation = useMutation({
    mutationFn: async ({ prev, next }: { prev: Page[]; next: Page[] }) => {
      const bySlug = new Map(prev.map((p) => [p.slug, p]))
      const changed = next.filter((p) => bySlug.get(p.slug)?.navOrder !== p.navOrder)
      await Promise.all(
        changed.map((p) =>
          adminSavePage({
            data: {
              originalSlug: p.slug,
              slug: p.slug,
              title: p.title,
              body: p.body,
              seoDescription: p.seoDescription,
              showInNav: p.showInNav,
              navOrder: p.navOrder,
            },
          }),
        ),
      )
    },
    onMutate: async ({ prev, next }) => {
      await queryClient.cancelQueries({ queryKey: adminPagesQuery().queryKey })
      const prevData = queryClient.getQueryData<Page[]>(adminPagesQuery().queryKey) ?? prev
      queryClient.setQueryData<Page[]>(adminPagesQuery().queryKey, next)
      patchPageCaches(new Map(next.map((p) => [p.slug, p.navOrder])), Date.now())
      return { prev: prevData }
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(adminPagesQuery().queryKey, ctx.prev)
        patchPageCaches(new Map(ctx.prev.map((p) => [p.slug, p.navOrder])), Date.now())
      }
      toast.error('Could not reorder pages', errorMessage(err))
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (slug: string) => adminDeletePage({ data: { slug } }),
    onMutate: async (slug) => {
      await queryClient.cancelQueries({ queryKey: adminPagesQuery().queryKey })
      const prev = queryClient.getQueryData<Page[]>(adminPagesQuery().queryKey)
      queryClient.setQueryData<Page[]>(adminPagesQuery().queryKey, (old) => old?.filter((p) => p.slug !== slug))
      return { prev }
    },
    onError: (err, _slug, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(adminPagesQuery().queryKey, ctx.prev)
      toast.error('Could not delete page', errorMessage(err))
    },
    onSuccess: (_res, slug) => {
      toast.success('Page deleted')
      queryClient.removeQueries({ queryKey: adminPageQuery(slug).queryKey, exact: true })
      queryClient.removeQueries({ queryKey: pageQuery(slug).queryKey, exact: true })
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
    },
  })

  function movePage(index: number, delta: -1 | 1) {
    const target = index + delta
    if (target < 0 || target >= pages.length) return
    const prev = pages
    const reordered = [...pages]
    const moved = reordered[index]!
    reordered[index] = reordered[target]!
    reordered[target] = moved
    const now = Date.now()
    const next = reordered.map((p, i) => (p.navOrder === i ? p : { ...p, navOrder: i, updatedAt: now }))
    reorderMutation.mutate({ prev, next })
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await deleteMutation.mutateAsync(deleteTarget.slug)
      setDeleteTarget(null)
    } catch {
      // handled by mutation onError
    }
  }

  const reordering = reorderMutation.isPending

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl leading-none sm:text-4xl">Pages</h1>
          <p className="mt-2 text-sm text-text-2">
            {pages.length} {pages.length === 1 ? 'page' : 'pages'} · {navCount} in nav
          </p>
        </div>
        <Link to="/admin/pages/new" className={buttonVariants({ variant: 'primary', size: 'md' })}>
          <Plus />
          New page
        </Link>
      </div>

      <section className="mt-6 overflow-hidden rounded-lg border-2 border-line bg-surface shadow-pop-2">
        {pages.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-4 py-14 text-center">
            <Sticker name="mascot-reading" className="w-36" />
            <h2 className="text-lg font-black">No pages yet</h2>
            <p className="max-w-sm text-sm text-text-2">
              Make a page for your about, contact or anything else that doesn&rsquo;t belong in a blog post.
            </p>
            <Link to="/admin/pages/new" className={buttonVariants({ variant: 'primary', size: 'md' })}>
              <Plus />
              New page
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-line bg-surface-2 text-left font-mono text-[11px] font-bold text-text-3">
                  <th scope="col" className="w-full px-2 py-2.5 font-bold sm:px-3">Title</th>
                  <th scope="col" className="w-20 px-3 py-2.5 font-bold">In nav</th>
                  <th scope="col" className="w-28 px-3 py-2.5 font-bold">Nav order</th>
                  <th scope="col" className="hidden w-32 px-3 py-2.5 font-bold lg:table-cell">Updated</th>
                  <th scope="col" className="w-14 px-3 py-2.5 text-right font-bold">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pages.map((page, index) => {
                  const patchPending =
                    patchMutation.isPending && patchMutation.variables?.page.slug === page.slug
                  const deletePending = deleteMutation.isPending && deleteMutation.variables === page.slug
                  return (
                    <tr
                      key={page.slug}
                      onMouseEnter={() => void queryClient.prefetchQuery(adminPageQuery(page.slug))}
                      className="border-b-2 border-border transition-colors last:border-b-0 hover:bg-surface-2"
                    >
                      <td className="max-w-0 px-2 py-2.5 sm:px-3">
                        <Link
                          to="/admin/pages/$slug"
                          params={{ slug: page.slug }}
                          onFocus={() => void queryClient.prefetchQuery(adminPageQuery(page.slug))}
                          className="block truncate font-black text-text no-underline hover:underline hover:decoration-accent hover:decoration-2 hover:underline-offset-2"
                          title={page.title}
                        >
                          {page.title}
                        </Link>
                        <span className="mt-0.5 block truncate font-mono text-[11px] font-medium text-text-3">
                          /{page.slug}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 align-middle">
                        <Switch
                          checked={page.showInNav}
                          disabled={patchPending}
                          onCheckedChange={(checked) =>
                            patchMutation.mutate({ page, patch: { showInNav: checked } })
                          }
                          aria-label={
                            page.showInNav
                              ? `Hide ${page.title} from navigation`
                              : `Show ${page.title} in navigation`
                          }
                        />
                      </td>
                      <td className="px-3 py-2.5 align-middle">
                        <div className="flex items-center gap-1.5">
                          <div className="flex flex-col gap-0.5">
                            <button
                              type="button"
                              aria-label={`Move ${page.title} up`}
                              title="Move up"
                              disabled={index === 0 || reordering}
                              onClick={() => movePage(index, -1)}
                              className="pressable grid h-6 w-7 cursor-pointer place-items-center rounded-sm border-2 border-line bg-surface text-text shadow-pop-1 hover:bg-highlight disabled:pointer-events-none disabled:opacity-35"
                            >
                              <ChevronUp className="size-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Move ${page.title} down`}
                              title="Move down"
                              disabled={index === pages.length - 1 || reordering}
                              onClick={() => movePage(index, 1)}
                              className="pressable grid h-6 w-7 cursor-pointer place-items-center rounded-sm border-2 border-line bg-surface text-text shadow-pop-1 hover:bg-highlight disabled:pointer-events-none disabled:opacity-35"
                            >
                              <ChevronDown className="size-3.5" aria-hidden="true" />
                            </button>
                          </div>
                          <span className="font-mono text-xs font-bold text-text-2" aria-hidden="true">
                            {page.navOrder}
                          </span>
                        </div>
                      </td>
                      <td className="hidden px-3 py-2.5 align-middle font-mono text-xs font-medium whitespace-nowrap text-text-3 lg:table-cell">
                        {timeAgo(page.updatedAt)}
                      </td>
                      <td className="px-3 py-2.5 text-right align-middle">
                        <Menu>
                          <MenuTrigger aria-label={`Actions for ${page.title}`}>
                            <MoreHorizontal />
                          </MenuTrigger>
                          <MenuContent>
                            <MenuItem
                              onClick={() =>
                                navigate({ to: '/admin/pages/$slug', params: { slug: page.slug } })
                              }
                            >
                              <Pencil />
                              Edit
                            </MenuItem>
                            <MenuItem
                              onClick={() => window.open(`/${page.slug}`, '_blank', 'noopener')}
                            >
                              <ExternalLink />
                              View
                            </MenuItem>
                            <MenuSeparator />
                            <MenuItem
                              disabled={deletePending}
                              onClick={() => setDeleteTarget(page)}
                              className="text-danger data-[highlighted]:bg-red data-[highlighted]:text-ink"
                            >
                              <Trash2 />
                              Delete
                            </MenuItem>
                          </MenuContent>
                        </Menu>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeleteTarget(null)
        }}
        title="Delete this page?"
        description={
          deleteTarget ? (
            <>
              “{deleteTarget.title}” at /{deleteTarget.slug} will be removed permanently. This can&rsquo;t be
              undone.
            </>
          ) : null
        }
        confirmLabel="Delete page"
        danger
        pending={deleteMutation.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}
