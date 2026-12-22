import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '#/components/admin/confirm-dialog'
import { AdminPage, Ago, dangerItemClass, EmptyState, PageHeader, rowTitleClass, Section } from '#/components/admin/kit'
import { errorMessage } from '#/components/admin/utils'
import { buttonVariants } from '#/components/ui/button'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '#/components/ui/menu'
import { Switch } from '#/components/ui/switch'
import { useToast } from '#/components/ui/toast'
import { adminPageQuery, adminPagesQuery, pageQuery, qk } from '#/lib/queries'
import type { Page } from '#/lib/types'
import { cn } from '#/lib/utils'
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
    <AdminPage>
      <PageHeader
        title="Pages"
        description="Standalone pages like Contact. The order here is the order in the site menu."
        actions={
          <Link to="/admin/pages/new" className={buttonVariants({ variant: 'primary' })}>
            <Plus />
            New page
          </Link>
        }
      />

      <Section flush className="mt-6">
        {pages.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No pages yet"
            action={
              <Link to="/admin/pages/new" className={buttonVariants()}>
                <Plus />
                Make a page
              </Link>
            }
          >
            For anything that is not a blog post or a project.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-border">
            {pages.map((page, index) => {
              const patchPending = patchMutation.isPending && patchMutation.variables?.page.slug === page.slug
              const deletePending = deleteMutation.isPending && deleteMutation.variables === page.slug
              return (
                <li
                  key={page.slug}
                  onMouseEnter={() => void queryClient.prefetchQuery(adminPageQuery(page.slug))}
                  className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 py-2 pr-2 pl-4 transition-colors hover:bg-muted/50 sm:gap-x-5 sm:pr-3 sm:pl-5 md:grid-cols-[minmax(0,1fr)_7rem_auto_auto]"
                >
                  <div className="relative min-w-0 py-1">
                    <Link
                      to="/admin/pages/$slug"
                      params={{ slug: page.slug }}
                      onFocus={() => void queryClient.prefetchQuery(adminPageQuery(page.slug))}
                      className={cn(rowTitleClass, 'truncate')}
                      title={page.title}
                    >
                      {page.title}
                    </Link>
                    <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
                      /{page.slug}
                      {page.subdomain ? ` · ${page.subdomain}.radityaharya.com` : ''}
                    </p>
                  </div>
                  <Ago ms={page.updatedAt} className="text-right text-[13px] text-muted-foreground max-md:hidden" />
                  <label className="flex cursor-pointer items-center gap-2 text-[13px] text-muted-foreground">
                    <span className="max-sm:sr-only">In menu</span>
                    <Switch
                      checked={page.showInNav}
                      disabled={patchPending}
                      onCheckedChange={(checked) => patchMutation.mutate({ page, patch: { showInNav: checked } })}
                      aria-label={`Show ${page.title} in the site menu`}
                    />
                  </label>
                  <Menu>
                    <MenuTrigger aria-label={`Actions for ${page.title}`}>
                      <MoreHorizontal />
                    </MenuTrigger>
                    <MenuContent>
                      <MenuItem onClick={() => navigate({ to: '/admin/pages/$slug', params: { slug: page.slug } })}>
                        <Pencil />
                        Edit
                      </MenuItem>
                      <MenuItem onClick={() => window.open(`/${page.slug}`, '_blank', 'noopener')}>
                        <ExternalLink />
                        View
                      </MenuItem>
                      <MenuSeparator />
                      <MenuItem disabled={index === 0 || reordering} onClick={() => movePage(index, -1)}>
                        <ArrowUp />
                        Move up
                      </MenuItem>
                      <MenuItem disabled={index === pages.length - 1 || reordering} onClick={() => movePage(index, 1)}>
                        <ArrowDown />
                        Move down
                      </MenuItem>
                      <MenuSeparator />
                      <MenuItem disabled={deletePending} onClick={() => setDeleteTarget(page)} className={dangerItemClass}>
                        <Trash2 />
                        Delete
                      </MenuItem>
                    </MenuContent>
                  </Menu>
                </li>
              )
            })}
          </ul>
        )}
      </Section>
      {pages.length ? <p className="mt-3 text-[13px] text-muted-foreground sm:hidden">The switch shows a page in the site menu.</p> : null}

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
    </AdminPage>
  )
}
