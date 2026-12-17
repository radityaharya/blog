import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import {
  ArrowDown,
  ArrowUp,
  FolderGit2,
  GripVertical,
  Pencil,
  Plus,
  Star,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Sticker } from '#/components/sticker'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Switch } from '#/components/ui/switch'
import { useToast } from '#/components/ui/toast'
import { ConfirmDialog } from '#/components/admin/confirm-dialog'
import { ProjectFormDialog, sortProjects } from '#/components/admin/project-form'
import { errorMessage } from '#/components/admin/utils'
import { adminProjectsQuery, qk, reposQuery } from '#/lib/queries'
import type { Project } from '#/lib/types'
import { cn } from '#/lib/utils'
import { adminDeleteProject, adminReorderProjects, adminSaveProject } from '#/server/fns/site'

export const Route = createFileRoute('/admin/projects')({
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
  const toast = useToast()

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Project | null>(null)
  const [formKey, setFormKey] = useState(0)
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

  const defaultSortOrder = useMemo(
    () => projects.reduce((max, project) => Math.max(max, project.sortOrder), -1) + 1,
    [projects],
  )

  function openCreate() {
    setEditing(null)
    setFormKey((key) => key + 1)
    setFormOpen(true)
  }

  function openEdit(project: Project) {
    setEditing(project)
    setFormKey((key) => key + 1)
    setFormOpen(true)
  }

  const patchMutation = useMutation({
    mutationFn: (vars: { project: Project; patch: Partial<Pick<Project, 'featured' | 'hidden'>> }) =>
      adminSaveProject({
        data: {
          id: vars.project.id,
          name: vars.project.name,
          repo: vars.project.repo,
          url: vars.project.url,
          description: vars.project.description,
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
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const fromHandle = active?.dataset.dragHandle === project.id
    const next = current.slice()
    const [moved] = next.splice(index, 1)
    next.splice(targetIndex, 0, moved)
    queryClient.setQueryData<Project[]>(adminProjectsQuery().queryKey, next)
    reorderMutation.mutate({ ids: next.map((entry) => entry.id), before: current })
    window.requestAnimationFrame(() => {
      const selector = fromHandle
        ? `[data-drag-handle="${project.id}"]`
        : `[data-move-id="${project.id}"][data-move-dir="${direction < 0 ? 'up' : 'down'}"]`
      document.querySelector<HTMLButtonElement>(selector)?.focus()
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
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl leading-none sm:text-4xl">Projects</h1>
          <p className="mt-2 text-sm text-text-2">
            {projects.length} {projects.length === 1 ? 'project' : 'projects'}
            {projects.length > 0
              ? ` · ${projects.filter((project) => project.featured).length} featured · ${
                  projects.filter((project) => project.hidden).length
                } hidden`
              : ''}
          </p>
        </div>
        <Button variant="primary" size="md" onClick={openCreate}>
          <Plus />
          Add project
        </Button>
      </div>

      {projects.length === 0 ? (
        <section className="mt-6 rounded-lg border-2 border-line bg-surface px-4 py-14 text-center shadow-pop-2">
          <Sticker name="mascot-building" size={160} className="mx-auto w-32" />
          <h2 className="mt-3 text-lg font-black">No projects yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-text-2">
            Add something you&rsquo;ve built — link a GitHub repo to pull in stars, language and a description
            automatically.
          </p>
          <Button variant="primary" size="md" className="mt-4" onClick={openCreate}>
            <Plus />
            Add project
          </Button>
        </section>
      ) : (
        <>
          <p className="mt-3 text-xs font-medium text-text-3">
            Drag the handle or use the arrow buttons to reorder. Featured projects appear first on the site; toggles
            save instantly.
          </p>
          <section className="mt-3 overflow-hidden rounded-lg border-2 border-line bg-surface shadow-pop-2">
            <ul className="divide-y-2 divide-border" aria-label="Projects">
              {projects.map((project, index) => {
                const dragging = draggingId === project.id
                return (
                  <li
                    key={project.id}
                    ref={(el) => {
                      if (el) rowRefs.current.set(project.id, el)
                      else rowRefs.current.delete(project.id)
                    }}
                    data-project-row={project.id}
                    className={cn(
                      'flex flex-col gap-3 px-3 py-3 transition-colors sm:flex-row sm:items-center sm:gap-4 sm:px-4',
                      project.hidden ? 'bg-surface-2' : 'hover:bg-surface-2/60',
                      dragging && 'relative z-10 bg-accent-soft',
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2 sm:items-center">
                      <button
                        type="button"
                        data-drag-handle={project.id}
                        aria-label={`Drag to reorder ${project.name}`}
                        title="Drag or use arrow keys to reorder"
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
                          'pressable grid size-9 shrink-0 cursor-grab touch-none place-items-center rounded-md border-2 border-line bg-surface text-text-2 shadow-pop-1 hover:bg-yellow hover:text-text active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50',
                          dragging && 'cursor-grabbing bg-yellow text-text',
                        )}
                      >
                        <GripVertical className="size-4" aria-hidden="true" />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <h2 className="min-w-0 truncate text-sm leading-tight font-black text-text sm:text-[0.95rem]">
                            {project.name}
                          </h2>
                          {project.hidden ? <Badge tone="neutral">Hidden</Badge> : null}
                          {project.featured ? (
                            <Badge tone="accent" className="gap-0.5">
                              <Star className="fill-current" aria-hidden="true" />
                              Featured
                            </Badge>
                          ) : null}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] font-bold text-text-3">
                          {project.repo ? (
                            <span className="inline-flex items-center gap-1">
                              <FolderGit2 className="size-3" aria-hidden="true" />
                              {project.repo}
                            </span>
                          ) : null}
                          {typeof project.stars === 'number' ? (
                            <span
                              className="inline-flex items-center gap-1"
                              title={`${project.stars} GitHub stars`}
                            >
                              <Star className="size-3" aria-hidden="true" />
                              {project.stars.toLocaleString('en')}
                            </span>
                          ) : null}
                          {project.language ? (
                            <span className="inline-flex items-center gap-1">
                              <span className="size-2 rounded-full border-2 border-line bg-accent" aria-hidden="true" />
                              {project.language}
                            </span>
                          ) : null}
                        </div>
                        {project.description ? (
                          <p className="mt-1 line-clamp-1 text-xs font-medium text-text-2" title={project.description}>
                            {project.description}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:flex-nowrap sm:gap-3">
                      <div className="flex items-center gap-1.5">
                        <Switch
                          checked={project.featured}
                          onCheckedChange={(checked) =>
                            patchMutation.mutate({ project, patch: { featured: checked } })
                          }
                          aria-label={`Featured: ${project.name}`}
                        />
                        <span className="text-xs font-black text-text-2">Featured</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Switch
                          checked={project.hidden}
                          onCheckedChange={(checked) =>
                            patchMutation.mutate({ project, patch: { hidden: checked } })
                          }
                          aria-label={`Hidden: ${project.name}`}
                        />
                        <span className="text-xs font-black text-text-2">Hidden</span>
                      </div>
                      <div className="ml-auto flex items-center gap-1.5 sm:ml-0">
                        <Button
                          type="button"
                          variant="default"
                          size="icon"
                          data-move-id={project.id}
                          data-move-dir="up"
                          aria-label={`Move ${project.name} up`}
                          title="Move up"
                          disabled={index === 0}
                          onClick={() => moveProject(project, -1)}
                        >
                          <ArrowUp />
                        </Button>
                        <Button
                          type="button"
                          variant="default"
                          size="icon"
                          data-move-id={project.id}
                          data-move-dir="down"
                          aria-label={`Move ${project.name} down`}
                          title="Move down"
                          disabled={index === projects.length - 1}
                          onClick={() => moveProject(project, 1)}
                        >
                          <ArrowDown />
                        </Button>
                        <Button
                          type="button"
                          variant="default"
                          size="icon"
                          aria-label={`Edit ${project.name}`}
                          title="Edit"
                          onClick={() => openEdit(project)}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          type="button"
                          variant="default"
                          size="icon"
                          className="hover:bg-red"
                          aria-label={`Delete ${project.name}`}
                          title="Delete"
                          onClick={() => setDeleteTarget(project)}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        </>
      )}

      <ProjectFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        project={editing}
        defaultSortOrder={defaultSortOrder}
        formKey={formKey}
      />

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
    </div>
  )
}
