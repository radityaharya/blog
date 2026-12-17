import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useBlocker } from '@tanstack/react-router'
import {
  Check,
  CircleAlert,
  ExternalLink,
  History,
  ImagePlus,
  Loader2,
  RotateCcw,
  Save,
  Send,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { adminSavePost } from '#/server/fns/posts'
import { Badge } from '#/components/ui/badge'
import { Button, buttonVariants } from '#/components/ui/button'
import { Dialog, DialogContent } from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { SelectContent, SelectItem, SelectRoot, SelectTrigger, SelectValue } from '#/components/ui/select'
import { Switch } from '#/components/ui/switch'
import { Textarea } from '#/components/ui/textarea'
import { useToast } from '#/components/ui/toast'
import {
  adminPostQuery,
  adminRevisionQuery,
  adminRevisionsQuery,
  qk,
} from '#/lib/queries'
import type { PostEditable, PostStatus } from '#/lib/types'
import { cn, formatDate, timeAgo } from '#/lib/utils'
import { ConfirmDialog } from './confirm-dialog'
import { MarkdownEditor } from './markdown-editor'
import { MediaPickerDialog } from './media-picker'
import { TagInput } from './tag-input'
import { errorMessage, fromDateTimeLocal, mediaKeyUrl, slugifyClient, toDateTimeLocal } from './utils'

export interface PostFormState {
  title: string
  slug: string
  body: string
  excerpt: string
  coverKey: string | null
  status: PostStatus
  featured: boolean
  seoTitle: string
  seoDescription: string
  publishedAt: number | null
  tags: string[]
}

function toFormState(p: PostEditable): PostFormState {
  return {
    title: p.title,
    slug: p.slug,
    body: p.body,
    excerpt: p.excerpt ?? '',
    coverKey: p.coverKey,
    status: p.status,
    featured: p.featured,
    seoTitle: p.seoTitle ?? '',
    seoDescription: p.seoDescription ?? '',
    publishedAt: p.publishedAt,
    tags: p.tags,
  }
}

const snap = (f: PostFormState) => JSON.stringify(f)

function savedAgo(ms: number) {
  const diff = Math.max(0, Date.now() - ms)
  const sec = Math.floor(diff / 1000)
  if (sec < 5) return 'just now'
  if (sec < 60) return `${sec}s ago`
  return timeAgo(ms)
}

interface Backup {
  savedAt: number
  form: PostFormState
  slugTouched: boolean
}

function readBackup(key: string): Backup | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Backup
    if (!parsed || typeof parsed.savedAt !== 'number' || !parsed.form) return null
    return parsed
  } catch {
    return null
  }
}

export function PostEditor({ initial }: { initial: PostEditable }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const backupKey = `admin:draft:${initial.id}`

  const initialForm = toFormState(initial)
  const [form, setForm] = useState<PostFormState>(initialForm)
  const [baseline, setBaseline] = useState(() => snap(initialForm))
  const [slugTouched, setSlugTouched] = useState(initial.title !== 'Untitled post')
  const slugTouchedRef = useRef(slugTouched)
  slugTouchedRef.current = slugTouched

  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [hasSaved, setHasSaved] = useState(false)
  const [lastSavedAt, setLastSavedAt] = useState(initial.updatedAt)
  const [titleError, setTitleError] = useState(false)
  const [backupAvailable, setBackupAvailable] = useState<Backup | null>(null)
  const [coverPickerOpen, setCoverPickerOpen] = useState(false)
  const [revisionsOpen, setRevisionsOpen] = useState(false)
  const [selectedRevId, setSelectedRevId] = useState<number | null>(null)

  const titleRef = useRef<HTMLTextAreaElement | null>(null)
  const formRef = useRef(form)
  formRef.current = form
  const baselineRef = useRef(baseline)
  baselineRef.current = baseline
  const dirty = snap(form) !== baseline
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty

  useEffect(() => {
    const resize = () => {
      const el = titleRef.current
      if (!el) return
      el.style.height = 'auto'
      el.style.height = `${el.scrollHeight}px`
    }
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [form.title])

  const [, setTick] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setTick((v) => v + 1), 15_000)
    return () => window.clearInterval(t)
  }, [])

  // Look for a local backup newer than what the server has.
  useEffect(() => {
    const backup = readBackup(backupKey)
    if (!backup) return
    if (backup.savedAt > initial.updatedAt && snap(backup.form) !== snap(toFormState(initial))) {
      setBackupAvailable(backup)
    } else {
      try {
        localStorage.removeItem(backupKey)
      } catch {
        // ignore
      }
    }
  }, [backupKey, initial])

  // Keep a local backup while dirty; write on unmount/beforeunload too.
  useEffect(() => {
    if (!dirty) return
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(
          backupKey,
          JSON.stringify({ savedAt: Date.now(), form, slugTouched: slugTouchedRef.current } satisfies Backup),
        )
      } catch {
        // storage may be unavailable
      }
    }, 400)
    return () => window.clearTimeout(t)
  }, [form, dirty, backupKey])

  const writeBackupNow = () => {
    if (!dirtyRef.current) return
    try {
      localStorage.setItem(
        backupKey,
        JSON.stringify({
          savedAt: Date.now(),
          form: formRef.current,
          slugTouched: slugTouchedRef.current,
        } satisfies Backup),
      )
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    const onBeforeUnload = () => writeBackupNow()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      writeBackupNow()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backupKey])

  const deleteBackup = () => {
    try {
      localStorage.removeItem(backupKey)
    } catch {
      // ignore
    }
  }

  const saveMutation = useMutation({
    mutationFn: async (vars: { form: PostFormState; silent?: boolean; message?: string }) => {
      const payload = vars.form
      const slug = slugifyClient(payload.slug.trim() || payload.title.trim()) || initial.id
      const res = await adminSavePost({
        data: {
          id: initial.id,
          slug,
          title: payload.title.trim(),
          excerpt: payload.excerpt.trim() || null,
          body: payload.body,
          coverKey: payload.coverKey,
          status: payload.status,
          featured: payload.featured,
          seoTitle: payload.seoTitle.trim() || null,
          seoDescription: payload.seoDescription.trim() || null,
          publishedAt: payload.publishedAt,
          tags: payload.tags,
        },
      })
      return { res, payload, slug }
    },
    onSuccess: ({ res, payload }, vars) => {
      const savedForm: PostFormState = { ...payload, slug: res.slug }
      const current = formRef.current
      if (current.slug === payload.slug) {
        setForm((prev) => (prev.slug === res.slug ? prev : { ...prev, slug: res.slug }))
      }
      setBaseline(snap(savedForm))
      setLastSavedAt(res.updatedAt)
      setHasSaved(true)
      setSaveState('saved')
      if (snap(current) === snap({ ...payload, slug: res.slug })) deleteBackup()

      const editable: PostEditable = {
        id: initial.id,
        slug: res.slug,
        title: payload.title.trim(),
        excerpt: payload.excerpt.trim() || null,
        body: payload.body,
        coverKey: payload.coverKey,
        status: payload.status,
        featured: payload.featured,
        seoTitle: payload.seoTitle.trim() || null,
        seoDescription: payload.seoDescription.trim() || null,
        publishedAt: payload.publishedAt,
        createdAt: initial.createdAt,
        updatedAt: res.updatedAt,
        tags: payload.tags,
      }
      queryClient.setQueryData(adminPostQuery(initial.id).queryKey, editable)
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
      if (vars.message) toast.success(vars.message)
    },
    onError: (err, vars) => {
      setSaveState('error')
      if (!vars.silent) toast.error('Could not save post', errorMessage(err))
    },
  })

  const savingRef = useRef(false)
  const queuedRef = useRef<{ form: PostFormState; opts: SaveOpts } | null>(null)

  interface SaveOpts {
    silent?: boolean
    message?: string
  }

  async function runSave(formToSave: PostFormState = formRef.current, opts: SaveOpts = {}) {
    if (!formToSave.title.trim()) {
      if (!opts.silent) {
        setTitleError(true)
        titleRef.current?.focus()
        toast.error('Add a title first', 'Every post needs a title before it can be saved.')
      }
      return
    }
    if (savingRef.current) {
      queuedRef.current = { form: formToSave, opts }
      return
    }
    savingRef.current = true
    setSaveState('saving')
    try {
      await saveMutation.mutateAsync({ form: formToSave, ...opts })
    } catch {
      // error state handled in onError
    } finally {
      savingRef.current = false
      const queued = queuedRef.current
      queuedRef.current = null
      if (queued) void saveRef.current(queued.form, queued.opts)
    }
  }
  const saveRef = useRef(runSave)
  saveRef.current = runSave

  // Autosave drafts, 2s after the last change.
  useEffect(() => {
    if (form.status !== 'draft' || !dirty || !form.title.trim()) return
    const t = window.setTimeout(() => {
      void saveRef.current(formRef.current, { silent: true })
    }, 2000)
    return () => window.clearTimeout(t)
  }, [form, dirty])

  // ⌘S / Ctrl+S saves (keeps current status).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void saveRef.current(formRef.current, { message: 'Post saved' })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const blocker = useBlocker({
    shouldBlockFn: () => dirtyRef.current,
    enableBeforeUnload: () => dirtyRef.current,
    withResolver: true,
  })

  function setField<K extends keyof PostFormState>(key: K, value: PostFormState[K]) {
    setForm((prev) => {
      const next = { ...prev, [key]: value }
      if (key === 'title' && !slugTouchedRef.current) {
        next.slug = slugifyClient(String(value))
      }
      return next
    })
    if (key === 'title' && titleError) setTitleError(false)
  }

  function handlePublish() {
    if (!form.title.trim()) {
      setTitleError(true)
      titleRef.current?.focus()
      toast.error('Add a title first', 'Every post needs a title before it can be published.')
      return
    }
    const next: PostFormState = {
      ...form,
      status: 'published',
      publishedAt: form.publishedAt ?? Date.now(),
    }
    setForm(next)
    void runSave(next, { message: 'Post published' })
  }

  function handlePrimary() {
    if (form.status === 'draft') handlePublish()
    else if (!form.title.trim()) {
      setTitleError(true)
      titleRef.current?.focus()
      toast.error('Add a title first')
    } else {
      void runSave(form, { message: 'Changes saved' })
    }
  }

  function restoreBackup() {
    if (!backupAvailable) return
    setForm(backupAvailable.form)
    setSlugTouched(backupAvailable.slugTouched)
    slugTouchedRef.current = backupAvailable.slugTouched
    setBackupAvailable(null)
    toast.info('Local backup restored', 'Review it and save to keep these changes.')
  }

  function discardBackup() {
    deleteBackup()
    setBackupAvailable(null)
  }

  // Revisions drawer data
  const { data: revisions = [], isLoading: revisionsLoading } = useQuery({
    ...adminRevisionsQuery(initial.id),
    enabled: revisionsOpen,
  })
  const { data: revision, isLoading: revisionLoading } = useQuery({
    ...adminRevisionQuery(selectedRevId ?? 0),
    enabled: revisionsOpen && selectedRevId !== null,
  })

  useEffect(() => {
    if (!revisionsOpen) return
    if (revisions.length && (selectedRevId === null || !revisions.some((r) => r.id === selectedRevId))) {
      setSelectedRevId(revisions[0]!.id)
    }
  }, [revisionsOpen, revisions, selectedRevId])

  function restoreRevision() {
    if (!revision) return
    setForm((prev) => ({ ...prev, title: revision.title, body: revision.body }))
    setRevisionsOpen(false)
    toast.info('Revision restored into the editor', 'Review the changes and save to keep them.')
  }

  const previewSlug = slugifyClient(form.slug.trim() || form.title.trim()) || initial.slug
  const previewHref = `/blog/${previewSlug}${form.status === 'draft' ? '?preview=1' : ''}`
  const coverUrl = mediaKeyUrl(form.coverKey)

  const seoTitleValue = form.seoTitle.trim() || form.title.trim() || 'Post title'
  const seoDescValue =
    form.seoDescription.trim() ||
    form.excerpt.trim() ||
    'Write a short description so readers know what this post is about.'
  const saving = saveState === 'saving'

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={form.status === 'published' ? 'green' : 'yellow'}>
              {form.status === 'published' ? 'Published' : 'Draft'}
            </Badge>
            <span
              aria-live="polite"
              className={cn(
                'inline-flex items-center gap-1.5 font-mono text-xs font-bold',
                saveState === 'error'
                  ? 'text-danger'
                  : dirty
                    ? 'text-accent-text'
                    : 'text-text-3',
              )}
            >
              {saving ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  Saving…
                </>
              ) : saveState === 'error' ? (
                <>
                  <CircleAlert className="size-3.5" aria-hidden="true" />
                  Save failed
                </>
              ) : dirty ? (
                <>
                  <CircleAlert className="size-3.5" aria-hidden="true" />
                  Unsaved changes
                </>
              ) : (
                <>
                  <Check className="size-3.5" aria-hidden="true" />
                  {hasSaved ? `Saved ${savedAgo(lastSavedAt)}` : `Last updated ${timeAgo(lastSavedAt)}`}
                </>
              )}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="default" size="sm" onClick={() => setRevisionsOpen(true)}>
            <History />
            Revisions
          </Button>
          <a
            href={previewHref}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: 'default', size: 'sm' })}
          >
            <ExternalLink />
            {form.status === 'published' ? 'View on site' : 'Preview draft'}
          </a>
          <Button
            variant="default"
            size="sm"
            onClick={() => void runSave(form, { message: 'Post saved' })}
            disabled={saving}
            title="Save (⌘S)"
          >
            <Save />
            Save
          </Button>
          <Button variant="primary" size="sm" onClick={handlePrimary} disabled={saving}>
            {form.status === 'published' ? <Save /> : <Send />}
            {form.status === 'published' ? 'Update' : 'Publish'}
          </Button>
        </div>
      </div>

      <div className="mt-4">
        <label htmlFor="post-title" className="sr-only">
          Post title
        </label>
        <textarea
          ref={titleRef}
          id="post-title"
          rows={1}
          value={form.title}
          onChange={(e) => setField('title', e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault()
          }}
          placeholder="Post title"
          aria-invalid={titleError || undefined}
          className={cn(
            'block min-h-10 w-full resize-none overflow-hidden rounded-md border-2 bg-surface px-3 py-2.5 font-display text-2xl leading-tight text-text shadow-pop-1 transition-shadow placeholder:text-text-3 focus:shadow-pop-2 sm:text-3xl',
            titleError ? 'border-danger' : 'border-line',
          )}
        />
        {titleError ? (
          <p role="alert" className="mt-1.5 text-xs font-black text-danger">
            A title is required.
          </p>
        ) : null}
      </div>

      {backupAvailable ? (
        <div className="tile-sm mt-4 flex flex-wrap items-center gap-3 rounded-md bg-yellow px-3 py-2.5 text-sm font-bold">
          <RotateCcw className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            Found a local backup from {timeAgo(backupAvailable.savedAt)} that&rsquo;s newer than the saved
            version.
          </span>
          <span className="flex items-center gap-2">
            <Button variant="default" size="sm" onClick={restoreBackup}>
              Restore
            </Button>
            <Button variant="ghost" size="sm" onClick={discardBackup}>
              Discard
            </Button>
          </span>
        </div>
      ) : null}

      <div className="mt-5 grid gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="min-w-0">
          <MarkdownEditor
            value={form.body}
            onChange={(body) => setField('body', body)}
            placeholder="Write your post in markdown…"
            footerExtra={
              <span className={cn(dirty && 'text-accent-text')}>
                {dirty
                  ? form.status === 'draft'
                    ? 'Unsaved changes · autosaves 2s after you stop typing'
                    : 'Unsaved changes · manual saves only'
                  : form.status === 'draft'
                    ? 'Autosaves 2s after you stop typing'
                    : 'Manual saves only'}
              </span>
            }
          />
        </div>

        <aside aria-label="Post settings" className="min-w-0 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:self-start xl:overflow-y-auto">
          <div className="overflow-hidden rounded-lg border-2 border-line bg-surface shadow-pop-2">
            <div className="flex items-center gap-2 border-b-2 border-line bg-surface-2 px-4 py-3">
              <SlidersHorizontal className="size-4 text-text-2" aria-hidden="true" />
              <h2 className="text-sm font-black">Post settings</h2>
            </div>
            <div className="flex flex-col gap-4 p-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="post-slug" className="text-xs font-black text-text-2">
                  Slug
                </label>
                <div className="flex overflow-hidden rounded-md border-2 border-line bg-surface shadow-pop-1 focus-within:shadow-pop-2 focus-within:outline-3 focus-within:-outline-offset-2 focus-within:outline-ring">
                  <span className="flex shrink-0 items-center border-r-2 border-line bg-surface-2 px-2 font-mono text-[11px] font-bold text-text-3">
                    /blog/
                  </span>
                  <input
                    id="post-slug"
                    value={form.slug}
                    onChange={(e) => {
                      setSlugTouched(true)
                      slugTouchedRef.current = true
                      setForm((prev) => ({ ...prev, slug: e.target.value }))
                    }}
                    placeholder="auto-from-title"
                    className="h-9 min-w-0 flex-1 bg-transparent px-2 font-mono text-xs font-bold text-text outline-none placeholder:font-medium placeholder:text-text-3"
                  />
                </div>
                <p className="font-mono text-[11px] font-medium text-text-3">
                  radityaharya.com/blog/{previewSlug}
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="post-excerpt" className="text-xs font-black text-text-2">
                    Excerpt
                  </label>
                  <span
                    className={cn(
                      'font-mono text-[11px] font-bold',
                      form.excerpt.length > 500 ? 'text-danger' : 'text-text-3',
                    )}
                  >
                    {form.excerpt.length}/500
                  </span>
                </div>
                <Textarea
                  id="post-excerpt"
                  value={form.excerpt}
                  onChange={(e) => setField('excerpt', e.target.value)}
                  placeholder="A short teaser for cards and search results."
                  maxLength={500}
                  rows={3}
                  className="min-h-20 text-sm"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="post-tags" className="text-xs font-black text-text-2">
                  Tags
                </label>
                <div id="post-tags">
                  <TagInput value={form.tags} onChange={(tags) => setField('tags', tags)} />
                </div>
                <p className="text-[11px] font-medium text-text-3">Enter or comma adds · Backspace removes</p>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-black text-text-2">Cover image</span>
                {coverUrl ? (
                  <div className="flex flex-col gap-2">
                    <img
                      src={coverUrl}
                      alt="Cover preview"
                      className="aspect-video w-full rounded-md border-2 border-line object-cover shadow-pop-1"
                    />
                    <div className="flex gap-2">
                      <Button variant="default" size="sm" onClick={() => setCoverPickerOpen(true)}>
                        Change
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setField('coverKey', null)}>
                        <Trash2 />
                        Remove
                      </Button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCoverPickerOpen(true)}
                    className="pressable flex cursor-pointer flex-col items-center gap-1 rounded-md border-2 border-dashed border-line bg-surface-2 px-3 py-5 text-sm font-black text-text shadow-pop-1 hover:bg-accent-soft"
                  >
                    <ImagePlus className="size-5 text-text-2" aria-hidden="true" />
                    Choose cover
                  </button>
                )}
              </div>

              <div className="h-0.5 bg-border" aria-hidden="true" />

              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-black text-text">Featured</p>
                  <p className="text-[11px] font-medium text-text-3">Pin near the top of the blog.</p>
                </div>
                <Switch
                  checked={form.featured}
                  onCheckedChange={(checked) => setField('featured', checked)}
                  aria-label="Featured post"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="post-status" className="text-xs font-black text-text-2">
                  Status
                </label>
                <SelectRoot
                  value={form.status}
                  items={{ draft: 'Draft', published: 'Published' }}
                  onValueChange={(v) => {
                    const next = (v as PostStatus) ?? 'draft'
                    setForm((prev) => ({
                      ...prev,
                      status: next,
                      publishedAt: next === 'published' && !prev.publishedAt ? Date.now() : prev.publishedAt,
                    }))
                  }}
                >
                  <SelectTrigger id="post-status" className="h-9">
                    <SelectValue>{(v) => ((v as PostStatus) === 'published' ? 'Published' : 'Draft')}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="published">Published</SelectItem>
                  </SelectContent>
                </SelectRoot>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="post-published-at" className="text-xs font-black text-text-2">
                  Publish date
                </label>
                <Input
                  id="post-published-at"
                  type="datetime-local"
                  value={toDateTimeLocal(form.publishedAt)}
                  onChange={(e) => setField('publishedAt', fromDateTimeLocal(e.target.value))}
                  className="h-9 font-mono text-xs"
                />
                <p className="text-[11px] font-medium text-text-3">
                  Leave empty to stamp the time when you publish.
                </p>
              </div>

              <div className="h-0.5 bg-border" aria-hidden="true" />

              <div>
                <h3 className="text-sm font-black">Search appearance</h3>
                <p className="mt-0.5 text-[11px] font-medium text-text-3">
                  Optional overrides for Google and social cards.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="post-seo-title" className="text-xs font-black text-text-2">
                    SEO title
                  </label>
                  <span
                    className={cn(
                      'font-mono text-[11px] font-bold',
                      form.seoTitle.length > 60 ? 'text-danger' : 'text-text-3',
                    )}
                  >
                    {form.seoTitle.length}/60
                  </span>
                </div>
                <Input
                  id="post-seo-title"
                  value={form.seoTitle}
                  onChange={(e) => setField('seoTitle', e.target.value)}
                  placeholder={form.title || 'Defaults to the post title'}
                  maxLength={200}
                  className="h-9 text-sm"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="post-seo-desc" className="text-xs font-black text-text-2">
                    SEO description
                  </label>
                  <span
                    className={cn(
                      'font-mono text-[11px] font-bold',
                      form.seoDescription.length > 160 ? 'text-danger' : 'text-text-3',
                    )}
                  >
                    {form.seoDescription.length}/160
                  </span>
                </div>
                <Textarea
                  id="post-seo-desc"
                  value={form.seoDescription}
                  onChange={(e) => setField('seoDescription', e.target.value)}
                  placeholder="One or two sentences for search results."
                  maxLength={300}
                  rows={3}
                  className="min-h-20 text-sm"
                />
              </div>

              <div className="rounded-md border-2 border-border bg-surface-2 p-3" aria-label="Search result preview">
                <div className="flex items-center gap-2">
                  <img
                    src="/favicon-32.png"
                    alt=""
                    width={16}
                    height={16}
                    className="size-4 rounded-full border border-line"
                  />
                  <span className="text-xs font-bold text-text">Raditya Harya</span>
                  <span className="truncate font-mono text-[10px] font-medium text-text-3">
                    radityaharya.com › blog › {previewSlug}
                  </span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-[15px] leading-snug font-bold text-accent-text">
                  {seoTitleValue}
                </p>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-text-2">{seoDescValue}</p>
              </div>
            </div>
          </div>
        </aside>
      </div>

      <MediaPickerDialog
        open={coverPickerOpen}
        onOpenChange={setCoverPickerOpen}
        title="Choose a cover image"
        onSelect={(item) => setField('coverKey', item.key)}
      />

      <Dialog open={revisionsOpen} onOpenChange={setRevisionsOpen}>
        <DialogContent
          side="right"
          title="Revisions"
          description="Snapshots saved before each edit. Restoring replaces the editor content."
        >
          <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
            <div className="max-h-44 shrink-0 overflow-y-auto border-b-2 border-line bg-surface-2 p-2 sm:max-h-none sm:w-56 sm:border-r-2 sm:border-b-0">
              {revisionsLoading ? (
                <p className="p-2 text-sm text-text-2">Loading revisions…</p>
              ) : revisions.length === 0 ? (
                <p className="p-2 text-sm text-text-2">
                  No revisions yet. One is saved automatically the next time you edit the title or body.
                </p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {revisions.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedRevId(r.id)}
                        aria-current={selectedRevId === r.id ? 'true' : undefined}
                        className={cn(
                          'w-full cursor-pointer rounded-md border-2 px-2.5 py-2 text-left transition-colors',
                          selectedRevId === r.id
                            ? 'border-line bg-accent-soft shadow-pop-1'
                            : 'border-transparent hover:border-line hover:bg-surface',
                        )}
                      >
                        <span className="block truncate text-sm font-black text-text">{r.title}</span>
                        <span className="mt-0.5 block font-mono text-[10px] font-bold text-text-3">
                          {formatDate(r.createdAt)} · {timeAgo(r.createdAt)}
                        </span>
                        <span className="mt-1 line-clamp-2 block text-[11px] leading-snug text-text-2">
                          {r.bodyPreview}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              {selectedRevId === null ? (
                <p className="text-sm text-text-2">Pick a revision to preview it.</p>
              ) : revisionLoading ? (
                <p className="text-sm text-text-2">Loading revision…</p>
              ) : revision ? (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-black text-text">{revision.title}</h3>
                      <p className="font-mono text-[11px] font-bold text-text-3">Captured {timeAgo(
                        revisions.find((r) => r.id === selectedRevId)?.createdAt ?? Date.now(),
                      )}</p>
                    </div>
                    <Button variant="primary" size="sm" onClick={restoreRevision}>
                      <RotateCcw />
                      Restore this version
                    </Button>
                  </div>
                  <pre className="rounded-md border-2 border-line bg-bg p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-text">
                    {revision.body}
                  </pre>
                </div>
              ) : (
                <p className="text-sm text-text-2">Could not load this revision.</p>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={blocker.status === 'blocked'}
        onOpenChange={(open) => {
          if (!open) blocker.reset?.()
        }}
        title="Leave with unsaved changes?"
        description="Your latest edits haven't been saved to the site yet. You can keep editing, or leave and discard them."
        confirmLabel="Leave page"
        cancelLabel="Keep editing"
        danger
        onConfirm={() => blocker.proceed?.()}
      />
    </div>
  )
}

export default PostEditor
