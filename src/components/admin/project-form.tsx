import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from '@tanstack/react-form'
import { FolderGit2, Image as ImageIcon, Loader2, X } from 'lucide-react'
import { useId, useMemo, useRef, useState } from 'react'
import { Button } from '#/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter, dialogFormClass } from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import { useToast } from '#/components/ui/toast'
import { adminProjectsQuery, qk, reposQuery } from '#/lib/queries'
import type { GithubRepo, Project } from '#/lib/types'
import { cn } from '#/lib/utils'
import { adminSaveProject } from '#/server/fns/site'
import { FormField, ToggleRow } from './kit'
import { MediaPickerDialog } from './media-picker'
import { errorMessage, mediaKeyUrl } from './utils'

export interface SaveProjectInput {
  id?: string
  name: string
  repo?: string | null
  url?: string | null
  description?: string | null
  body?: string
  coverKey?: string | null
  featured?: boolean
  hidden?: boolean
  sortOrder?: number
}

export function sortProjects(list: Project[]): Project[] {
  return [...list].sort(
    (a, b) => Number(b.featured) - Number(a.featured) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
  )
}

function newId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function errorText(errors: readonly unknown[]): string {
  return errors
    .map((error) => {
      if (typeof error === 'string') return error
      if (error && typeof error === 'object' && 'message' in error) {
        return String((error as { message: unknown }).message)
      }
      return ''
    })
    .filter(Boolean)
    .join(' · ')
}

function validateName(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return 'Name is required'
  if (trimmed.length > 120) return 'Keep it under 120 characters'
  return undefined
}

function validateUrl(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return undefined
  if (trimmed.length > 500) return 'URL is too long'
  try {
    const url = new URL(trimmed)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'Use an http:// or https:// URL'
  } catch {
    return 'Enter a valid URL like https://example.com'
  }
  return undefined
}

function validateDescription(value: string) {
  if (value.trim().length > 1000) return 'Keep it under 1000 characters'
  return undefined
}

export function ProjectFormDialog({
  open,
  onOpenChange,
  project,
  defaultSortOrder,
  formKey = 0,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  project: Project | null
  defaultSortOrder: number
  formKey?: number
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="lg"
        title={project ? project.name : 'Add project'}
      >
        <ProjectForm
          key={`${project?.id ?? 'new'}-${formKey}`}
          project={project}
          defaultSortOrder={defaultSortOrder}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}

function ProjectForm({
  project,
  defaultSortOrder,
  onDone,
}: {
  project: Project | null
  defaultSortOrder: number
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const uid = useId()
  const { data: repos = [], isLoading: reposLoading } = useQuery(reposQuery())
  const [pickerOpen, setPickerOpen] = useState(false)
  const [urlText, setUrlText] = useState(() =>
    project?.coverKey && /^https?:\/\//.test(project.coverKey) ? project.coverKey : '',
  )

  const saveMutation = useMutation({
    mutationFn: (data: SaveProjectInput) => adminSaveProject({ data }),
    onMutate: async (data) => {
      await queryClient.cancelQueries({ queryKey: adminProjectsQuery().queryKey })
      const prev = queryClient.getQueryData<Project[]>(adminProjectsQuery().queryKey)
      const repoMeta = data.repo
        ? repos.find((repo) => repo.name.toLowerCase() === data.repo!.toLowerCase())
        : undefined
      const sameRepo = !!project?.repo && project.repo.toLowerCase() === (data.repo ?? '').toLowerCase()
      const nextProject: Project = {
        id: data.id ?? newId(),
        slug: project?.slug ?? '',
        body: data.body ?? '',
        name: data.name,
        repo: data.repo ?? null,
        url: data.url ?? repoMeta?.url ?? (sameRepo ? project?.url ?? null : null),
        description:
          data.description ?? repoMeta?.description ?? (sameRepo ? project?.description ?? null : null),
        coverKey: data.coverKey ?? null,
        coverUrl: mediaKeyUrl(data.coverKey ?? null),
        featured: data.featured ?? false,
        hidden: data.hidden ?? false,
        sortOrder: data.sortOrder ?? 0,
        stars: repoMeta?.stars ?? (sameRepo ? project?.stars : undefined),
        language: repoMeta?.language ?? (sameRepo ? project?.language ?? null : null),
        topics: repoMeta?.topics ?? (sameRepo ? project?.topics : undefined),
        pushedAt: repoMeta?.pushedAt ?? (sameRepo ? project?.pushedAt : undefined),
      }
      queryClient.setQueryData<Project[]>(adminProjectsQuery().queryKey, (old) => {
        const list = old ?? []
        const exists = list.some((entry) => entry.id === nextProject.id)
        const merged = exists
          ? list.map((entry) => (entry.id === nextProject.id ? nextProject : entry))
          : [...list, nextProject]
        return sortProjects(merged)
      })
      return { prev, isNew: !project }
    },
    onError: (err, _data, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(adminProjectsQuery().queryKey, ctx.prev)
      toast.error('Could not save project', errorMessage(err))
    },
    onSuccess: (_res, _data, ctx) => {
      toast.success(ctx?.isNew ? 'Project added' : 'Project updated')
    },
    onSettled: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
    },
  })

  const form = useForm({
    defaultValues: {
      name: project?.name ?? '',
      repo: project?.repo ?? '',
      url: project?.url ?? '',
      description: project?.description ?? '',
      body: project?.body ?? '',
      coverKey: project?.coverKey ?? '',
      featured: project?.featured ?? false,
      hidden: project?.hidden ?? false,
    },
    onSubmitInvalid: () => {
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('[data-project-form] [aria-invalid="true"]')?.focus()
      })
    },
    onSubmit: async ({ value }) => {
      const id = project?.id ?? newId()
      const data: SaveProjectInput = {
        id,
        name: value.name.trim(),
        repo: value.repo.trim() || null,
        url: value.url.trim() || null,
        description: value.description.trim() || null,
        body: value.body,
        coverKey: value.coverKey.trim() || null,
        featured: value.featured,
        hidden: value.hidden,
        sortOrder: project?.sortOrder ?? defaultSortOrder,
      }
      try {
        await saveMutation.mutateAsync(data)
        onDone()
      } catch {
        // toast handled by mutation onError
      }
    },
  })

  return (
    <>
      <form
        data-project-form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void form.handleSubmit()
        }}
        className={dialogFormClass}
      >
        <DialogBody>
          <form.Subscribe selector={(state) => state.values.repo}>
            {(repoValue) => {
              const selectedRepo = repoValue.trim()
                ? repos.find((repo) => repo.name.toLowerCase() === repoValue.trim().toLowerCase()) ?? null
                : null
              return (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <form.Field name="name" validators={{ onChange: ({ value }) => validateName(value) }}>
                      {(field) => {
                        const error = errorText(field.state.meta.errors)
                        const id = `${uid}-name`
                        return (
                          <FormField label="Name" htmlFor={id} error={error}>
                            <Input
                              id={id}
                              value={field.state.value}
                              onChange={(e) => field.handleChange(e.target.value)}
                              onBlur={field.handleBlur}
                              placeholder={selectedRepo?.name ?? 'Project name'}
                              maxLength={120}
                              autoFocus={!project}
                              autoComplete="off"
                              aria-invalid={error ? true : undefined}
                              aria-describedby={error ? `${id}-error` : undefined}
                            />
                          </FormField>
                        )
                      }}
                    </form.Field>

                    <form.Field name="repo">
                      {(field) => (
                        <FormField
                          label="GitHub repo"
                          htmlFor={`${uid}-repo`}
                          optional
                          hint={
                            selectedRepo
                              ? [`${selectedRepo.stars.toLocaleString('en')} stars`, selectedRepo.language].filter(Boolean).join(' · ')
                              : 'Fills in stars, language and a description.'
                          }
                        >
                          <RepoCombobox
                            id={`${uid}-repo`}
                            value={field.state.value}
                            repos={repos}
                            loading={reposLoading}
                            placeholder="Search your repos"
                            onValueChange={field.handleChange}
                            onSelectRepo={(repo) => {
                              const currentName = form.getFieldValue('name')
                              const previousRepo = form.getFieldValue('repo')
                              if (
                                !currentName.trim() ||
                                currentName.trim().toLowerCase() === previousRepo.trim().toLowerCase()
                              ) {
                                form.setFieldValue('name', repo.name)
                              }
                            }}
                          />
                        </FormField>
                      )}
                    </form.Field>
                  </div>

                  <form.Field name="url" validators={{ onChange: ({ value }) => validateUrl(value) }}>
                    {(field) => {
                      const error = errorText(field.state.meta.errors)
                      const id = `${uid}-url`
                      return (
                        <FormField label="Live URL" htmlFor={id} optional error={error}>
                          <Input
                            id={id}
                            type="url"
                            inputMode="url"
                            value={field.state.value}
                            onChange={(e) => field.handleChange(e.target.value)}
                            onBlur={field.handleBlur}
                            placeholder={selectedRepo?.url ?? 'https://example.com'}
                            autoComplete="off"
                            aria-invalid={error ? true : undefined}
                            aria-describedby={error ? `${id}-error` : undefined}
                          />
                        </FormField>
                      )
                    }}
                  </form.Field>

                  <form.Field name="description" validators={{ onChange: ({ value }) => validateDescription(value) }}>
                    {(field) => {
                      const error = errorText(field.state.meta.errors)
                      const id = `${uid}-description`
                      return (
                        <FormField label="Description" htmlFor={id} count={[field.state.value.length, 1000]} error={error} hint="One or two lines for the project card. Leave it empty to use the one from GitHub.">
                          <Textarea
                            id={id}
                            rows={3}
                            value={field.state.value}
                            onChange={(e) => field.handleChange(e.target.value)}
                            onBlur={field.handleBlur}
                            maxLength={1000}
                            placeholder={selectedRepo?.description || 'What is it?'}
                            aria-invalid={error ? true : undefined}
                            aria-describedby={error ? `${id}-error` : undefined}
                          />
                        </FormField>
                      )
                    }}
                  </form.Field>

                  <form.Field name="body">
                    {(field) => {
                      const id = `${uid}-body`
                      return (
                        <FormField label="Case study" htmlFor={id} optional hint="Markdown. Each ## heading becomes a section on the project page.">
                          <Textarea
                            id={id}
                            rows={10}
                            value={field.state.value}
                            onChange={(e) => field.handleChange(e.target.value)}
                            onBlur={field.handleBlur}
                            maxLength={50000}
                            className="font-mono text-[13px] leading-6"
                            placeholder={'## The problem\n\nWhat was painful.\n\n## The approach\n\nWhat you did about it.'}
                          />
                        </FormField>
                      )
                    }}
                  </form.Field>

                  <form.Field name="coverKey">
                    {(field) => {
                      const preview = mediaKeyUrl(field.state.value || null)
                      const picked = !!field.state.value && !/^https?:\/\//.test(field.state.value)
                      return (
                        <FormField
                          label="Cover image"
                          htmlFor={`${uid}-cover-url`}
                          optional
                          hint={picked ? `From your media: ${field.state.value.split('/').pop()}` : 'Wide images (16:9) look best.'}
                        >
                          {preview ? (
                            <div key={field.state.value} className="relative overflow-hidden rounded-lg bg-muted">
                              <img
                                src={preview}
                                alt=""
                                className="aspect-video max-h-56 w-full object-cover"
                                onError={(e) => {
                                  e.currentTarget.style.visibility = 'hidden'
                                }}
                              />
                              <Button
                                size="icon"
                                className="absolute top-2 right-2 bg-card"
                                onClick={() => {
                                  setUrlText('')
                                  field.handleChange('')
                                }}
                                aria-label="Remove cover image"
                              >
                                <X />
                              </Button>
                            </div>
                          ) : null}
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <Input
                              id={`${uid}-cover-url`}
                              type="url"
                              inputMode="url"
                              value={urlText}
                              onChange={(e) => {
                                const next = e.target.value
                                setUrlText(next)
                                field.handleChange(next.trim())
                              }}
                              placeholder="Paste an image URL"
                              autoComplete="off"
                            />
                            <Button className="h-10 shrink-0" onClick={() => setPickerOpen(true)}>
                              <ImageIcon />
                              Pick from media
                            </Button>
                          </div>
                        </FormField>
                      )
                    }}
                  </form.Field>
                </>
              )
            }}
          </form.Subscribe>

          <div className="flex flex-col gap-4 border-t border-border pt-4">
            <form.Field name="featured">
              {(field) => (
                <ToggleRow
                  id={`${uid}-featured`}
                  title="Featured"
                  description="Shows on the home page and first in the project list."
                  checked={field.state.value}
                  onCheckedChange={(checked) => field.handleChange(checked)}
                />
              )}
            </form.Field>
            <form.Field name="hidden">
              {(field) => (
                <ToggleRow
                  id={`${uid}-hidden`}
                  title="Hidden"
                  description="Keeps it out of the public site. Only you see it here."
                  checked={field.state.value}
                  onCheckedChange={(checked) => field.handleChange(checked)}
                />
              )}
            </form.Field>
          </div>
        </DialogBody>

        <DialogFooter>
          <Button type="button" variant="default" onClick={onDone} disabled={saveMutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? <Loader2 className="animate-spin" /> : null}
            {saveMutation.isPending ? 'Saving…' : project ? 'Save changes' : 'Add project'}
          </Button>
        </DialogFooter>
      </form>

      <MediaPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onSelect={(item) => {
          setUrlText('')
          form.setFieldValue('coverKey', item.key)
        }}
        title="Choose cover image"
      />
    </>
  )
}

function RepoCombobox({
  id,
  value,
  repos,
  loading,
  placeholder,
  onValueChange,
  onSelectRepo,
}: {
  id?: string
  value: string
  repos: GithubRepo[]
  loading: boolean
  placeholder: string
  onValueChange: (value: string) => void
  onSelectRepo: (repo: GithubRepo) => void
}) {
  const listboxId = useId()
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const blurTimer = useRef<number | null>(null)

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase()
    const list = q
      ? repos.filter((repo) => {
          const hay = `${repo.name} ${repo.description ?? ''} ${repo.language ?? ''} ${repo.topics.join(' ')}`.toLowerCase()
          return hay.includes(q)
        })
      : repos
    return list.slice(0, 30)
  }, [repos, value])

  function openList() {
    if (blurTimer.current) {
      window.clearTimeout(blurTimer.current)
      blurTimer.current = null
    }
    setOpen(true)
  }

  function choose(repo: GithubRepo) {
    setOpen(false)
    setActiveIndex(-1)
    onSelectRepo(repo)
    onValueChange(repo.name)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      openList()
      if (filtered.length) setActiveIndex((index) => (index + 1) % filtered.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      openList()
      if (filtered.length) setActiveIndex((index) => (index <= 0 ? filtered.length - 1 : index - 1))
    } else if (e.key === 'Enter') {
      if (open && activeIndex >= 0 && filtered[activeIndex]) {
        e.preventDefault()
        choose(filtered[activeIndex])
      } else {
        const exact = repos.find((repo) => repo.name.toLowerCase() === value.trim().toLowerCase())
        if (exact) {
          e.preventDefault()
          choose(exact)
        } else {
          setOpen(false)
          setActiveIndex(-1)
        }
      }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
      setActiveIndex(-1)
    } else if (e.key === 'Tab') {
      setOpen(false)
      setActiveIndex(-1)
    }
  }

  const activeOptionId =
    open && activeIndex >= 0 && filtered[activeIndex] ? `${listboxId}-option-${activeIndex}` : undefined

  return (
    <div className="relative">
      <div className="relative">
        <Input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeOptionId}
          value={value}
          onChange={(e) => {
            onValueChange(e.target.value)
            setActiveIndex(-1)
            openList()
          }}
          onFocus={openList}
          onBlur={() => {
            blurTimer.current = window.setTimeout(() => {
              setOpen(false)
              setActiveIndex(-1)
            }, 120)
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          className="pr-9"
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground">
          {loading ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <FolderGit2 className="size-4" aria-hidden="true" />
          )}
        </span>
      </div>
      {open ? (
        <ul
          id={listboxId}
          role="listbox"
          aria-label="GitHub repositories"
          className="absolute inset-x-0 top-full z-40 mt-1 max-h-60 overflow-y-auto rounded-lg border border-border bg-card p-1 shadow-[var(--shadow-float)]"
        >
          {filtered.length === 0 ? (
            <li className="px-2 py-2 text-[13px] text-muted-foreground">
              {loading
                ? 'Loading repos…'
                : value.trim()
                  ? 'No match. You can still type a repo name.'
                  : 'No repos found. Type the repo name.'}
            </li>
          ) : (
            filtered.map((repo, index) => (
              <li
                key={repo.name}
                id={`${listboxId}-option-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(repo)}
                className={cn('flex cursor-pointer flex-col justify-center rounded-sm px-2 py-1.5 text-left touch:min-h-11',
                  index === activeIndex && 'bg-muted',
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium">{repo.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {[repo.language, repo.stars ? `${repo.stars.toLocaleString('en')} stars` : null].filter(Boolean).join(' · ')}
                  </span>
                </span>
                {repo.description ? (
                  <span className="line-clamp-1 text-xs text-muted-foreground">{repo.description}</span>
                ) : null}
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  )
}

export default ProjectFormDialog
