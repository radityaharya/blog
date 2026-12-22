import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ExternalLink, FolderGit2, Image as ImageIcon, Loader2, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Button, buttonVariants } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import { useToast } from '#/components/ui/toast'
import { adminProjectsQuery, qk, reposQuery } from '#/lib/queries'
import type { GithubRepo, Project } from '#/lib/types'
import { cn } from '#/lib/utils'
import { adminSaveProject } from '#/server/fns/site'
import { EditorBar, TitleField } from './editor-parts'
import { AdminPage, FormField, LeaveGuard, Section, Status, ToggleRow } from './kit'
import { MarkdownEditor } from './markdown-editor'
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

interface ProjectFormState {
  name: string
  repo: string
  url: string
  description: string
  body: string
  coverKey: string
  featured: boolean
  hidden: boolean
}

const toFormState = (project: Project | null): ProjectFormState => ({
  name: project?.name ?? '',
  repo: project?.repo ?? '',
  url: project?.url ?? '',
  description: project?.description ?? '',
  body: project?.body ?? '',
  coverKey: project?.coverKey ?? '',
  featured: project?.featured ?? false,
  hidden: project?.hidden ?? false,
})

const snap = (f: ProjectFormState) => JSON.stringify(f)

/** Same editor as posts and pages: the case study in the middle, everything about the project beside it. `project` is null for a new one. */
export function ProjectEditor({ project, defaultSortOrder }: { project: Project | null; defaultSortOrder: number }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const { data: repos = [], isLoading: reposLoading } = useQuery(reposQuery())

  const [id] = useState(() => project?.id ?? newId())
  const [form, setForm] = useState(() => toFormState(project))
  const [baseline, setBaseline] = useState(() => snap(toFormState(project)))
  const [failed, setFailed] = useState(false)
  const [nameError, setNameError] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [coverText, setCoverText] = useState(() => (/^https?:\/\//.test(form.coverKey) ? form.coverKey : ''))

  const nameRef = useRef<HTMLTextAreaElement | null>(null)
  const formRef = useRef(form)
  formRef.current = form
  const dirty = snap(form) !== baseline
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty

  function setField<K extends keyof ProjectFormState>(key: K, value: ProjectFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
    if (key === 'name') setNameError(false)
  }

  const saveMutation = useMutation({
    mutationFn: ({ data }: { data: SaveProjectInput; form: ProjectFormState }) => adminSaveProject({ data }),
    onMutate: async ({ data }) => {
      await queryClient.cancelQueries({ queryKey: adminProjectsQuery().queryKey })
      const prev = queryClient.getQueryData<Project[]>(adminProjectsQuery().queryKey)
      const repoMeta = data.repo ? repos.find((repo) => repo.name.toLowerCase() === data.repo!.toLowerCase()) : undefined
      const sameRepo = !!project?.repo && project.repo.toLowerCase() === (data.repo ?? '').toLowerCase()
      const nextProject: Project = {
        id,
        slug: project?.slug ?? '',
        body: data.body ?? '',
        caseStudy: Boolean(data.body?.trim()),
        name: data.name,
        repo: data.repo ?? null,
        url: data.url ?? repoMeta?.url ?? (sameRepo ? project?.url ?? null : null),
        description: data.description ?? repoMeta?.description ?? (sameRepo ? project?.description ?? null : null),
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
        const exists = list.some((entry) => entry.id === id)
        return sortProjects(exists ? list.map((entry) => (entry.id === id ? nextProject : entry)) : [...list, nextProject])
      })
      return { prev }
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(adminProjectsQuery().queryKey, ctx.prev)
      setFailed(true)
      toast.error('Could not save project', errorMessage(err))
    },
    onSuccess: async (_res, vars) => {
      setBaseline(snap(vars.form))
      setFailed(false)
      toast.success(project ? 'Project saved' : 'Project added')
      if (!project) {
        dirtyRef.current = false
        await navigate({ to: '/admin/projects/$id', params: { id }, replace: true, ignoreBlocker: snap(formRef.current) === snap(vars.form) })
      }
    },
    onSettled: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
    },
  })

  const urlError = validateUrl(form.url)
  const descriptionError = validateDescription(form.description)

  function save() {
    const value = formRef.current
    if (saveMutation.isPending) return
    const problem = validateName(value.name)
    if (problem) {
      setNameError(true)
      nameRef.current?.focus()
      toast.error('Add a name first', problem)
      return
    }
    const invalid = validateUrl(value.url) ?? validateDescription(value.description)
    if (invalid) {
      document.getElementById(validateUrl(value.url) ? 'project-url' : 'project-description')?.focus()
      toast.error('Check the details', invalid)
      return
    }
    saveMutation.mutate({
      form: value,
      data: {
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
      },
    })
  }
  const saveRef = useRef(save)
  saveRef.current = save

  // ⌘S / Ctrl+S saves.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        saveRef.current()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const saving = saveMutation.isPending
  const selectedRepo = form.repo.trim() ? repos.find((repo) => repo.name.toLowerCase() === form.repo.trim().toLowerCase()) ?? null : null
  const cover = mediaKeyUrl(form.coverKey || null)
  const coverFromMedia = !!form.coverKey && !/^https?:\/\//.test(form.coverKey)

  return (
    <AdminPage wide>
      <EditorBar
        state={saving ? 'saving' : failed ? 'error' : dirty ? 'dirty' : 'saved'}
        saved={project ? 'Saved' : 'Not saved yet'}
        status={<Status tone={form.hidden ? 'off' : 'on'}>{form.hidden ? 'Hidden' : 'Public'}</Status>}
      >
        {project?.slug && !project.hidden ? (
          <a href={`/projects/${project.slug}`} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'ghost', className: 'touch:px-3' })} aria-label="View on the site">
            <ExternalLink />
            <span className="max-sm:hidden">View</span>
          </a>
        ) : null}
        <Button variant="primary" onClick={save} disabled={saving || !dirty} title={dirty ? 'Save (⌘S)' : 'Nothing new to save'}>
          {project ? 'Save' : 'Add project'}
        </Button>
      </EditorBar>

      <TitleField id="project-name" label="Project name" value={form.name} onChange={(v) => setField('name', v.slice(0, 120))} error={nameError} inputRef={nameRef} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start xl:gap-5">
        <MarkdownEditor
          value={form.body}
          onChange={(body) => setField('body', body)}
          placeholder={'Write the case study\n\n## The problem\n\n## The approach'}
          minHeight="480px"
          footerExtra="Each ## heading becomes a section"
        />

        <div id="editor-settings" role="group" aria-label="Project settings" className="grid min-w-0 scroll-mt-20 md:scroll-mt-32 gap-4 md:max-xl:grid-cols-2 md:max-xl:items-start">
          <Section title="Details" className="overflow-visible">
            <FormField
              label="GitHub repo"
              htmlFor="project-repo"
              optional
              hint={
                selectedRepo
                  ? [`${selectedRepo.stars.toLocaleString('en')} ${selectedRepo.stars === 1 ? 'star' : 'stars'}`, selectedRepo.language].filter(Boolean).join(' · ')
                  : 'Fills in stars, language and a description.'
              }
            >
              <RepoCombobox
                id="project-repo"
                value={form.repo}
                repos={repos}
                loading={reposLoading}
                placeholder="Search your repos"
                onValueChange={(v) => setField('repo', v)}
                onSelectRepo={(repo) => {
                  const { name, repo: previous } = formRef.current
                  if (!name.trim() || name.trim().toLowerCase() === previous.trim().toLowerCase()) setField('name', repo.name)
                }}
              />
            </FormField>
            <FormField label="Live URL" htmlFor="project-url" optional error={urlError}>
              <Input
                id="project-url"
                type="url"
                inputMode="url"
                value={form.url}
                onChange={(e) => setField('url', e.target.value)}
                placeholder={selectedRepo?.url ?? 'https://example.com'}
                autoComplete="off"
                aria-invalid={urlError ? true : undefined}
                aria-describedby={urlError ? 'project-url-error' : undefined}
              />
            </FormField>
            <FormField
              label="Description"
              htmlFor="project-description"
              count={[form.description.length, 1000]}
              error={descriptionError}
              hint="One or two lines for the project card. Empty uses the one from GitHub."
            >
              <Textarea
                id="project-description"
                rows={4}
                value={form.description}
                onChange={(e) => setField('description', e.target.value)}
                maxLength={1000}
                placeholder={selectedRepo?.description || 'What is it?'}
                aria-invalid={descriptionError ? true : undefined}
              />
            </FormField>
          </Section>

          <Section title="Visibility">
            <ToggleRow id="project-featured" title="Featured" description="Shows on the home page and first in the project list." checked={form.featured} onCheckedChange={(v) => setField('featured', v)} />
            <ToggleRow id="project-hidden" title="Hidden" description="Keeps it off the public site. Only you see it here." checked={form.hidden} onCheckedChange={(v) => setField('hidden', v)} />
          </Section>

          <Section title="Cover image">
            {cover ? (
              <div key={form.coverKey} className="relative overflow-hidden rounded-lg bg-muted">
                <img
                  src={cover}
                  alt="Current cover"
                  className="aspect-video w-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.visibility = 'hidden'
                  }}
                />
                <Button
                  size="icon"
                  className="absolute top-2 right-2 bg-card"
                  onClick={() => {
                    setCoverText('')
                    setField('coverKey', '')
                  }}
                  aria-label="Remove cover image"
                >
                  <X />
                </Button>
              </div>
            ) : null}
            <Button className="self-start" onClick={() => setPickerOpen(true)}>
              <ImageIcon />
              Pick from media
            </Button>
            <FormField label="Or an image URL" htmlFor="project-cover-url" hint={coverFromMedia ? `Now from your media: ${form.coverKey.split('/').pop()}` : 'Wide images (16:9) look best.'}>
              <Input
                id="project-cover-url"
                type="url"
                inputMode="url"
                value={coverText}
                onChange={(e) => {
                  setCoverText(e.target.value)
                  setField('coverKey', e.target.value.trim())
                }}
                placeholder="https://"
                autoComplete="off"
              />
            </FormField>
          </Section>
        </div>
      </div>

      <MediaPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onSelect={(item) => {
          setCoverText('')
          setField('coverKey', item.key)
        }}
        title="Choose a cover image"
      />
      <LeaveGuard when={() => dirtyRef.current} />
    </AdminPage>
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
