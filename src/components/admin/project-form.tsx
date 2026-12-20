import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from '@tanstack/react-form'
import { FolderGit2, Image as ImageIcon, Loader2, Star, X } from 'lucide-react'
import { useId, useMemo, useRef, useState } from 'react'
import { Button } from '#/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { Switch } from '#/components/ui/switch'
import { Textarea } from '#/components/ui/textarea'
import { useToast } from '#/components/ui/toast'
import { adminProjectsQuery, qk, reposQuery } from '#/lib/queries'
import type { GithubRepo, Project } from '#/lib/types'
import { cn } from '#/lib/utils'
import { adminSaveProject } from '#/server/fns/site'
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
        title={project ? 'Edit project' : 'Add project'}
        description={
          project
            ? 'Update how this project appears on your site.'
            : 'Link a GitHub repo to pull in stars, language and description.'
        }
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
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 sm:p-5">
          <form.Subscribe selector={(state) => state.values.repo}>
            {(repoValue) => {
              const selectedRepo = repoValue.trim()
                ? repos.find((repo) => repo.name.toLowerCase() === repoValue.trim().toLowerCase()) ?? null
                : null
              return (
                <>
                  <form.Field name="name" validators={{ onChange: ({ value }) => validateName(value) }}>
                    {(field) => {
                      const error = errorText(field.state.meta.errors)
                      const id = `${uid}-name`
                      return (
                        <div className="flex flex-col gap-1.5">
                          <label htmlFor={id} className="text-xs font-semibold text-text-2">
                            Name
                          </label>
                          <Input
                            id={id}
                            value={field.state.value}
                            onChange={(e) => field.handleChange(e.target.value)}
                            onBlur={field.handleBlur}
                            placeholder={selectedRepo?.name ?? 'Project name'}
                            maxLength={120}
                            autoFocus
                            autoComplete="off"
                            aria-invalid={error ? true : undefined}
                            aria-describedby={error ? `${id}-error` : undefined}
                          />
                          {error ? (
                            <p id={`${id}-error`} role="alert" className="text-xs font-semibold text-danger">
                              {error}
                            </p>
                          ) : null}
                        </div>
                      )
                    }}
                  </form.Field>

                  <form.Field name="repo">
                    {(field) => (
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <label htmlFor={`${uid}-repo`} className="text-xs font-semibold text-text-2">
                            GitHub repo
                          </label>
                          <span className="font-mono text-[10px] font-semibold text-text-3">optional</span>
                        </div>
                        <RepoCombobox
                          id={`${uid}-repo`}
                          value={field.state.value}
                          repos={repos}
                          loading={reposLoading}
                          placeholder="Search your repos…"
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
                        <p className="text-xs font-medium text-text-3">
                          {selectedRepo
                            ? `★ ${selectedRepo.stars.toLocaleString('en')}${
                                selectedRepo.language ? ` · ${selectedRepo.language}` : ''
                              } · from GitHub`
                            : 'Pick a repo to borrow its name and description from GitHub.'}
                        </p>
                      </div>
                    )}
                  </form.Field>

                  <form.Field name="url" validators={{ onChange: ({ value }) => validateUrl(value) }}>
                    {(field) => {
                      const error = errorText(field.state.meta.errors)
                      const id = `${uid}-url`
                      return (
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <label htmlFor={id} className="text-xs font-semibold text-text-2">
                              Live URL
                            </label>
                            <span className="font-mono text-[10px] font-semibold text-text-3">optional</span>
                          </div>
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
                          {error ? (
                            <p id={`${id}-error`} role="alert" className="text-xs font-semibold text-danger">
                              {error}
                            </p>
                          ) : null}
                        </div>
                      )
                    }}
                  </form.Field>

                  <form.Field
                    name="description"
                    validators={{ onChange: ({ value }) => validateDescription(value) }}
                  >
                    {(field) => {
                      const error = errorText(field.state.meta.errors)
                      const id = `${uid}-description`
                      return (
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <label htmlFor={id} className="text-xs font-semibold text-text-2">
                              Description
                            </label>
                            <span className="font-mono text-[10px] font-semibold text-text-3">
                              {field.state.value.length}/1000
                            </span>
                          </div>
                          <Textarea
                            id={id}
                            rows={3}
                            value={field.state.value}
                            onChange={(e) => field.handleChange(e.target.value)}
                            onBlur={field.handleBlur}
                            maxLength={1000}
                            placeholder={
                              selectedRepo?.description || 'What is it? Leave blank to use the GitHub description.'
                            }
                            aria-invalid={error ? true : undefined}
                            aria-describedby={error ? `${id}-error` : undefined}
                          />
                          {error ? (
                            <p id={`${id}-error`} role="alert" className="text-xs font-semibold text-danger">
                              {error}
                            </p>
                          ) : null}
                        </div>
                      )
                    }}
                  </form.Field>

                  <form.Field name="body">
                    {(field) => {
                      const id = `${uid}-body`
                      return (
                        <div className="flex flex-col gap-1.5">
                          <label htmlFor={id} className="text-xs font-semibold text-text-2">
                            Case study <span className="font-normal text-text-3">(optional, markdown)</span>
                          </label>
                          <Textarea
                            id={id}
                            rows={8}
                            value={field.state.value}
                            onChange={(e) => field.handleChange(e.target.value)}
                            onBlur={field.handleBlur}
                            maxLength={50000}
                            className="font-mono text-[13px]"
                            placeholder={'## The problem\n\nWhat was painful.\n\n## The approach\n\nWhat you did about it.'}
                          />
                          <p className="text-xs text-text-3">Each ## heading becomes a section on the project page.</p>
                        </div>
                      )
                    }}
                  </form.Field>

                  <form.Field name="coverKey">
                    {(field) => {
                      const preview = mediaKeyUrl(field.state.value || null)
                      const picked = !!field.state.value && !/^https?:\/\//.test(field.state.value)
                      return (
                        <div className="flex flex-col gap-2">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-xs font-semibold text-text-2">Cover image</span>
                            <span className="font-mono text-[10px] font-semibold text-text-3">optional · 16:9 looks best</span>
                          </div>
                          {preview ? (
                            <div
                              key={field.state.value}
                              className="relative overflow-hidden rounded-md border border-border bg-sunken"
                            >
                              <img
                                src={preview}
                                alt=""
                                className="h-28 w-full object-cover"
                                onError={(e) => {
                                  e.currentTarget.style.visibility = 'hidden'
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setUrlText('')
                                  field.handleChange('')
                                }}
                                aria-label="Remove cover image"
                                className="pressable absolute top-2 right-2 grid size-8 cursor-pointer place-items-center rounded-md border border-border bg-surface text-text  hover:bg-destructive-soft"
                              >
                                <X className="size-4" />
                              </button>
                            </div>
                          ) : (
                            <div className="grid h-24 w-full place-items-center rounded-md border border-dashed border-border bg-surface-2 text-text-3">
                              <span className="flex items-center gap-2 text-xs font-semibold">
                                <ImageIcon className="size-4" aria-hidden="true" />
                                No cover image
                              </span>
                            </div>
                          )}
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <Input
                              id={`${uid}-cover-url`}
                              aria-label="Cover image URL"
                              type="url"
                              inputMode="url"
                              value={urlText}
                              onChange={(e) => {
                                const next = e.target.value
                                setUrlText(next)
                                field.handleChange(next.trim())
                              }}
                              placeholder="Or paste an image URL"
                              autoComplete="off"
                            />
                            <Button
                              type="button"
                              variant="default"
                              size="md"
                              className="shrink-0"
                              onClick={() => setPickerOpen(true)}
                            >
                              <ImageIcon />
                              Pick from media
                            </Button>
                          </div>
                          {picked ? (
                            <p className="truncate font-mono text-[10px] font-semibold text-text-3">
                              Using media library file · {field.state.value.split('/').pop()}
                            </p>
                          ) : null}
                        </div>
                      )
                    }}
                  </form.Field>
                </>
              )
            }}
          </form.Subscribe>

          <div className="grid gap-3 sm:grid-cols-2">
            <form.Field name="featured">
              {(field) => (
                <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface p-3 ">
                  <div className="min-w-0">
                    <label htmlFor={`${uid}-featured`} className="block cursor-pointer text-sm font-semibold text-text">
                      Featured
                    </label>
                    <p className="mt-0.5 text-xs font-medium text-text-2">
                      Show in the home page projects strip.
                    </p>
                  </div>
                  <Switch
                    id={`${uid}-featured`}
                    checked={field.state.value}
                    onCheckedChange={(checked) => field.handleChange(checked)}
                    aria-label="Featured"
                  />
                </div>
              )}
            </form.Field>
            <form.Field name="hidden">
              {(field) => (
                <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface p-3 ">
                  <div className="min-w-0">
                    <label htmlFor={`${uid}-hidden`} className="block cursor-pointer text-sm font-semibold text-text">
                      Hidden
                    </label>
                    <p className="mt-0.5 text-xs font-medium text-text-2">
                      Hide from the public projects page.
                    </p>
                  </div>
                  <Switch
                    id={`${uid}-hidden`}
                    checked={field.state.value}
                    onCheckedChange={(checked) => field.handleChange(checked)}
                    aria-label="Hidden"
                  />
                </div>
              )}
            </form.Field>
          </div>
        </div>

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
          className="pr-9 font-mono text-xs"
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-text-3">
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
          className="absolute inset-x-0 top-full z-40 mt-1 max-h-60 overflow-y-auto rounded-md border border-border bg-surface p-1 "
        >
          {filtered.length === 0 ? (
            <li className="px-2 py-2 text-xs font-semibold text-text-2">
              {loading
                ? 'Loading repos…'
                : value.trim()
                  ? 'No matching repo — you can keep typing.'
                  : 'No repos available. Type the repo name.'}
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
                className={cn( 'flex cursor-pointer flex-col gap-0.5 rounded-sm px-2 py-1.5 text-left',
                  index === activeIndex ? 'bg-muted' : 'hover:bg-surface-2',
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs font-semibold text-text">{repo.name}</span>
                  <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] font-semibold text-text-2">
                    <span className="inline-flex items-center gap-0.5">
                      <Star className="size-3" aria-hidden="true" />
                      {repo.stars.toLocaleString('en')}
                    </span>
                    {repo.language ? <span>{repo.language}</span> : null}
                  </span>
                </span>
                {repo.description ? (
                  <span className="line-clamp-1 text-[11px] font-medium text-text-2">{repo.description}</span>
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
