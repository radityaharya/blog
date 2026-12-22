import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  FolderGit2,
  GripVertical,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { buttonVariants } from '#/components/ui/button'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '#/components/ui/menu'
import { Switch } from '#/components/ui/switch'
import { useToast } from '#/components/ui/toast'
import { ConfirmDialog } from '#/components/admin/confirm-dialog'
import { AdminPage, dangerItemClass, EmptyState, PageHeader, Section } from '#/components/admin/kit'
import { sortProjects } from '#/components/admin/project-editor'
import { errorMessage } from '#/components/admin/utils'
import { adminProjectsQuery, qk, reposQuery } from '#/lib/queries'
import type { Project } from '#/lib/types'
import { cn } from '#/lib/utils'
import { adminDeleteProject, adminReorderProjects, adminSaveProject } from '#/server/fns/site'

export const Route = createFileRoute('/admin/projects/')({
  loader: ({ context: { queryClient } }) => {
    void queryClient.prefetchQuery(reposQuery())
    return queryClient.ensureQueryData(adminProjectsQuery())
  },
  head: () => ({ meta: [{ title: 'Projects · Admin' }] }),
  component: AdminProjects,
})

interface DragState {
  id: string
  pointerId: number
  before: Project[]
}

function AdminProjects() {
  const { data: projects } = useSuspenseQuery(adminProjectsQuery())
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()

  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)

  const rowRefs = useRef(new Map<string, HTMLLIElement>())
  const dragRef = useRef<DragState | null>(null)
  const dragCleanupRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.()
      dragCleanupRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!draggingId) return
    const previous = document.body.style.userSelect
    document.body.style.userSelect = 'none'
    return () => {
      document.body.style.userSelect = previous
    }
  }, [draggingId])

  const patchMutation = useMutation({
    mutationFn: (vars: { project: Project; patch: Partial<Pick<Project, 'featured' | 'hidden'>> }) =>
      adminSaveProject({
        data: {
          id: vars.project.id,
          name: vars.project.name,
          repo: vars.project.repo,
          url: vars.project.url,
          description: vars.project.description,
          // The server writes every field it is sent and defaults a missing body to '', which erased the case study.
          body: vars.project.body,
          coverKey: vars.project.coverKey,
          featured: vars.patch.featured ?? vars.project.featured,
          hidden: vars.patch.hidden ?? vars.project.hidden,
          sortOrder: vars.project.sortOrder,
        },
      }),
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: adminProjectsQuery().queryKey })
      const prev = queryClient.getQueryData<Project[]>(adminProjectsQuery().queryKey)
      queryClient.setQueryData<Project[]>(adminProjectsQuery().queryKey, (old) =>
        old
          ? sortProjects(old.map((project) => (project.id === vars.project.id ? { ...project, ...vars.patch } : project)))
          : old,
      )
      return { prev }
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(adminProjectsQuery().queryKey, ctx.prev)
      toast.error('Could not update project', errorMessage(err))
    },
    onSettled: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
    },
  })

  const reorderMutation = useMutation({
    mutationFn: (vars: { ids: string[]; before?: Project[] }) =>
      adminReorderProjects({ data: { ids: vars.ids } }),
    onMutate: async (vars) => {
      const prev = vars.before ?? queryClient.getQueryData<Project[]>(adminProjectsQuery().queryKey)
      await queryClient.cancelQueries({ queryKey: adminProjectsQuery().queryKey })
      queryClient.setQueryData<Project[]>(adminProjectsQuery().queryKey, (old) => {
        if (!old) return old
        const byId = new Map(old.map((project) => [project.id, project]))
        const ordered: Project[] = []
        vars.ids.forEach((id, index) => {
          const project = byId.get(id)
          if (project) {
            ordered.push({ ...project, sortOrder: index })
            byId.delete(id)
          }
        })
        for (const project of byId.values()) ordered.push(project)
        return ordered
      })
      return { prev }
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(adminProjectsQuery().queryKey, ctx.prev)
      toast.error('Could not save the new order', errorMessage(err))
    },
    onSettled: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminDeleteProject({ data: { id } }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: adminProjectsQuery().queryKey })
      const prev = queryClient.getQueryData<Project[]>(adminProjectsQuery().queryKey)
      queryClient.setQueryData<Project[]>(adminProjectsQuery().queryKey, (old) =>
        old?.filter((project) => project.id !== id),
      )
      return { prev }
    },
    onError: (err, _id, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(adminProjectsQuery().queryKey, ctx.prev)
      toast.error('Could not delete project', errorMessage(err))
    },
    onSuccess: (_res, id) => {
      toast.success('Project deleted')
      setDeleteTarget((current) => (current?.id === id ? null : current))
    },
    onSettled: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
    },
  })

  function confirmDelete() {
    if (!deleteTarget) return
    deleteMutation.mutate(deleteTarget.id)
  }

  function moveProject(project: Project, direction: -1 | 1) {
    if (reorderMutation.isPending) return
    const current = queryClient.getQueryData<Project[]>(adminProjectsQuery().queryKey) ?? projects
    const index = current.findIndex((entry) => entry.id === project.id)
    const targetIndex = index + direction
    if (index < 0 || targetIndex < 0 || targetIndex >= current.length) return
    const next = current.slice()
    const [moved] = next.splice(index, 1)
    next.splice(targetIndex, 0, moved)
    queryClient.setQueryData<Project[]>(adminProjectsQuery().queryKey, next)
    reorderMutation.mutate({ ids: next.map((entry) => entry.id), before: current })
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>(`[data-drag-handle="${project.id}"]`)?.focus()
    })
  }

  function startDrag(e: React.PointerEvent<HTMLButtonElement>, project: Project) {
    if (reorderMutation.isPending) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const current = queryClient.getQueryData<Project[]>(adminProjectsQuery().queryKey) ?? []
    if (current.length < 2) return
    e.preventDefault()
    dragCleanupRef.current?.()
    const state: DragState = { id: project.id, pointerId: e.pointerId, before: current }
    dragRef.current = state
    setDraggingId(project.id)
    void queryClient.cancelQueries({ queryKey: adminProjectsQuery().queryKey })

    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== state.pointerId) return
      const list = queryClient.getQueryData<Project[]>(adminProjectsQuery().queryKey)
      if (!list || list.length < 2) return
      const from = list.findIndex((entry) => entry.id === state.id)
      if (from < 0) return
      let target = from
      let bestDistance = Number.POSITIVE_INFINITY
      for (let i = 0; i < list.length; i++) {
        const el = rowRefs.current.get(list[i].id)
        if (!el) continue
        const rect = el.getBoundingClientRect()
        const distance = Math.abs(event.clientY - (rect.top + rect.bottom) / 2)
        if (distance < bestDistance) {
          bestDistance = distance
          target = i
        }
      }
      if (target === from) return
      event.preventDefault()
      const next = list.slice()
      const [moved] = next.splice(from, 1)
      next.splice(target, 0, moved)
      queryClient.setQueryData<Project[]>(adminProjectsQuery().queryKey, next)
    }

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      dragCleanupRef.current = null
    }

    const finish = (event: PointerEvent, cancelled: boolean) => {
      if (event.pointerId !== state.pointerId) return
      if (dragRef.current !== state) return
      cleanup()
      dragRef.current = null
      setDraggingId(null)
      if (cancelled) {
        queryClient.setQueryData<Project[]>(adminProjectsQuery().queryKey, state.before)
        return
      }
      const final = queryClient.getQueryData<Project[]>(adminProjectsQuery().queryKey) ?? state.before
      const ids = final.map((entry) => entry.id)
      const beforeIds = state.before.map((entry) => entry.id)
      if (ids.join('|') !== beforeIds.join('|')) {
        reorderMutation.mutate({ ids, before: state.before })
      }
    }

    const onUp = (event: PointerEvent) => finish(event, false)
    const onCancel = (event: PointerEvent) => finish(event, true)

    dragCleanupRef.current = cleanup
    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
  }

  return (
    <AdminPage>
      <PageHeader
        title="Projects"
        description="Your work, in the order visitors see it. Featured projects come first."
        actions={
          <Link to="/admin/projects/$id" params={{ id: 'new' }} className={buttonVariants({ variant: 'primary' })}>
            <Plus />
            Add project
          </Link>
        }
      />

      <Section flush className="mt-6">
        {projects.length === 0 ? (
          <EmptyState
            icon={FolderGit2}
            title="No projects yet"
            action={
              <Link to="/admin/projects/$id" params={{ id: 'new' }} className={buttonVariants()}>
                <Plus />
                Add the first one
              </Link>
            }
          >
            Link a GitHub repo to fill in stars, language and a description.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-border" aria-label="Projects">
            {projects.map((project, index) => {
              const dragging = draggingId === project.id
              const saving = patchMutation.isPending && patchMutation.variables?.project.id === project.id
              const meta = [
                project.repo,
                project.language,
                project.stars ? `${project.stars.toLocaleString('en')} ${project.stars === 1 ? 'star' : 'stars'}` : null,
              ].filter(Boolean)
              return (
                <li
                  key={project.id}
                  ref={(el) => {
                    if (el) rowRefs.current.set(project.id, el)
                    else rowRefs.current.delete(project.id)
                  }}
                  data-project-row={project.id}
                  className={cn(
                    'grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-1 py-2 pr-2 pl-1 transition-colors hover:bg-muted/50 touch:grid-cols-[2.75rem_minmax(0,1fr)_auto] sm:gap-x-2 sm:pr-3 sm:pl-2 lg:grid-cols-[2.25rem_minmax(0,1fr)_auto_auto] lg:gap-x-4',
                    dragging && 'relative z-10 bg-muted hover:bg-muted',
                  )}
                >
                  <button
                    type="button"
                    data-drag-handle={project.id}
                    aria-label={`Reorder ${project.name}. Drag, or use the up and down arrow keys.`}
                    title="Drag, or use the arrow keys"
                    onPointerDown={(e) => startDrag(e, project)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowUp') {
                        e.preventDefault()
                        moveProject(project, -1)
                      } else if (e.key === 'ArrowDown') {
                        e.preventDefault()
                        moveProject(project, 1)
                      }
                    }}
                    className={cn(
                      'grid size-9 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground touch:size-11',
                      dragging && 'cursor-grabbing text-foreground',
                    )}
                  >
                    <GripVertical className="size-4" aria-hidden="true" />
                  </button>

                  <Link to="/admin/projects/$id" params={{ id: project.id }} className="group/title min-w-0 py-1 text-foreground no-underline">
                    <span className={cn('block truncate text-sm font-medium underline-offset-4 group-hover/title:underline', project.hidden && 'text-muted-foreground')}>{project.name}</span>
                    {project.description ? (
                      <span className="mt-0.5 block truncate text-[13px] text-muted-foreground" title={project.description}>
                        {project.description}
                      </span>
                    ) : null}
                    {meta.length ? <span className="mt-0.5 block truncate text-xs text-muted-foreground">{meta.join(' · ')}</span> : null}
                  </Link>

                  <div className="flex items-center gap-5 text-[13px] text-muted-foreground max-lg:col-start-2 max-lg:row-start-2 max-lg:pt-1 max-lg:pb-2">
                    <label className="flex cursor-pointer items-center gap-2">
                      <Switch
                        checked={project.featured}
                        disabled={saving}
                        onCheckedChange={(checked) => patchMutation.mutate({ project, patch: { featured: checked } })}
                        aria-label={`Featured: ${project.name}`}
                      />
                      Featured
                    </label>
                    <label className="flex cursor-pointer items-center gap-2">
                      <Switch
                        checked={project.hidden}
                        disabled={saving}
                        onCheckedChange={(checked) => patchMutation.mutate({ project, patch: { hidden: checked } })}
                        aria-label={`Hidden: ${project.name}`}
                      />
                      Hidden
                    </label>
                  </div>

                  <Menu>
                    <MenuTrigger aria-label={`Actions for ${project.name}`} className="max-lg:col-start-3 max-lg:row-start-1">
                      <MoreHorizontal />
                    </MenuTrigger>
                    <MenuContent>
                      <MenuItem onClick={() => navigate({ to: '/admin/projects/$id', params: { id: project.id } })}>
                        <Pencil />
                        Edit
                      </MenuItem>
                      <MenuItem disabled={project.hidden} onClick={() => window.open(`/projects/${project.slug}`, '_blank', 'noopener')}>
                        <ExternalLink />
                        {project.hidden ? 'View (hidden)' : 'View'}
                      </MenuItem>
                      <MenuSeparator />
                      <MenuItem disabled={index === 0 || reorderMutation.isPending} onClick={() => moveProject(project, -1)}>
                        <ArrowUp />
                        Move up
                      </MenuItem>
                      <MenuItem disabled={index === projects.length - 1 || reorderMutation.isPending} onClick={() => moveProject(project, 1)}>
                        <ArrowDown />
                        Move down
                      </MenuItem>
                      <MenuSeparator />
                      <MenuItem onClick={() => setDeleteTarget(project)} className={dangerItemClass}>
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

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeleteTarget(null)
        }}
        title="Delete this project?"
        description={
          deleteTarget ? (
            <>
              “{deleteTarget.name}” will be removed from your projects. This can&rsquo;t be undone.
            </>
          ) : null
        }
        confirmLabel="Delete project"
        danger
        pending={deleteMutation.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </AdminPage>
  )
}
