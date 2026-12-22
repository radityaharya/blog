import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ExternalLink,
  History,
  ImagePlus,
  MoreHorizontal,
  RotateCcw,
  Save,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { adminSavePost } from '#/server/fns/posts'
import { Button, buttonVariants } from '#/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '#/components/ui/menu'
import { SelectContent, SelectItem, SelectRoot, SelectTrigger, SelectValue } from '#/components/ui/select'
import { Textarea } from '#/components/ui/textarea'
import { useToast } from '#/components/ui/toast'
import {
  adminPostQuery,
  adminRevisionQuery,
  adminRevisionsQuery,
  qk,
} from '#/lib/queries'
import type { PostEditable, PostStatus } from '#/lib/types'
import { cn } from '#/lib/utils'
import { AffixInput, EditorBar, SearchPreview, TitleField } from './editor-parts'
import { AdminPage, Ago, EmptyState, FormField, LeaveGuard, LocalTime, Section, Status, ToggleRow } from './kit'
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
    toast.info('Edits restored', 'Check them, then save to keep them.')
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
    toast.info('Earlier version restored', 'Check it, then save to keep it.')
  }

  const previewSlug = slugifyClient(form.slug.trim() || form.title.trim()) || initial.slug
  const previewHref = `/blog/${previewSlug}${form.status === 'draft' ? '?preview=1' : ''}`
  const coverUrl = mediaKeyUrl(form.coverKey)

  const seoTitleValue = form.seoTitle.trim() || form.title.trim() || 'Post title'
  const seoDescValue =
    form.seoDescription.trim() ||
    form.excerpt.trim() || 'Write a short description so readers know what this post is about.'
  const saving = saveState === 'saving'
  const live = form.status === 'published'

  return (
    <AdminPage wide>
      <EditorBar
        state={saving ? 'saving' : saveState === 'error' ? 'error' : dirty ? 'dirty' : 'saved'}
        saved={
          <>
            {hasSaved ? 'Saved' : 'Last edited'} <Ago ms={lastSavedAt} />
          </>
        }
        status={<Status tone={live ? 'on' : 'wait'}>{live ? 'Published' : 'Draft'}</Status>}
      >
        <Button variant="ghost" className="max-md:hidden" onClick={() => setRevisionsOpen(true)}>
          <History />
          History
        </Button>
        <a href={previewHref} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'ghost', className: 'max-md:hidden' })}>
          <ExternalLink />
          {live ? 'View' : 'Preview'}
        </a>
        <Menu>
          <MenuTrigger aria-label="More actions" className="md:hidden">
            <MoreHorizontal />
          </MenuTrigger>
          <MenuContent>
            <MenuItem onClick={() => window.open(previewHref, '_blank', 'noopener')}>
              <ExternalLink />
              {live ? 'View on the site' : 'Preview draft'}
            </MenuItem>
            <MenuItem onClick={() => setRevisionsOpen(true)}>
              <History />
              History
            </MenuItem>
            {live ? null : (
              <MenuItem disabled={saving || !dirty} onClick={() => void runSave(form, { message: 'Draft saved' })}>
                <Save />
                Save draft
              </MenuItem>
            )}
          </MenuContent>
        </Menu>
        {live ? null : (
          <Button className="max-md:hidden" onClick={() => void runSave(form, { message: 'Draft saved' })} disabled={saving || !dirty} title={dirty ? 'Save draft (⌘S)' : 'Nothing new to save'}>
            Save draft
          </Button>
        )}
        <Button
          variant="primary"
          onClick={handlePrimary}
          disabled={saving || (live && !dirty)}
          title={live ? (dirty ? 'Update (⌘S)' : 'Nothing new to save') : 'Publish this post'}
        >
          {live ? 'Update' : 'Publish'}
        </Button>
      </EditorBar>

      {backupAvailable ? (
        <div role="alert" className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-warning-soft py-2 pr-2 pl-4 text-sm text-warning">
          <RotateCcw className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 basis-60">
            This browser has unsaved edits from <Ago ms={backupAvailable.savedAt} /> that are newer than the saved version.
          </span>
          <span className="flex items-center gap-1">
            <Button variant="ghost" onClick={discardBackup}>
              Discard
            </Button>
            <Button onClick={restoreBackup}>Restore</Button>
          </span>
        </div>
      ) : null}

      <TitleField id="post-title" label="Post title" value={form.title} onChange={(v) => setField('title', v)} error={titleError} inputRef={titleRef} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start xl:gap-5">
        <MarkdownEditor
          value={form.body}
          onChange={(body) => setField('body', body)}
          placeholder="Write your post"
          footerExtra={live ? 'Changes go live when you press Update' : 'Saves by itself while you type'}
        />

        <div id="editor-settings" role="group" aria-label="Post settings" className="grid min-w-0 scroll-mt-20 md:scroll-mt-32 gap-4 md:max-xl:grid-cols-2 md:max-xl:items-start">
          <Section title="Publishing">
            <FormField label="Status" htmlFor="post-status">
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
                <SelectTrigger id="post-status" aria-label="Status">
                  <SelectValue>{(v) => ((v as PostStatus) === 'published' ? 'Published' : 'Draft')}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="published">Published</SelectItem>
                </SelectContent>
              </SelectRoot>
            </FormField>
            <FormField label="Publish date" htmlFor="post-published-at" hint="Empty uses the moment you publish.">
              <Input
                id="post-published-at"
                type="datetime-local"
                value={toDateTimeLocal(form.publishedAt)}
                onChange={(e) => setField('publishedAt', fromDateTimeLocal(e.target.value))}
              />
            </FormField>
            <ToggleRow id="post-featured" title="Featured" description="Shows near the top of the blog." checked={form.featured} onCheckedChange={(checked) => setField('featured', checked)} />
          </Section>

          <Section title="Details">
            <FormField label="Address" htmlFor="post-slug" hint={previewSlug !== form.slug.trim() ? `Becomes /blog/${previewSlug}` : undefined}>
              <AffixInput
                id="post-slug"
                prefix="/blog/"
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true)
                  slugTouchedRef.current = true
                  setForm((prev) => ({ ...prev, slug: e.target.value }))
                }}
                placeholder="from-the-title"
              />
            </FormField>
            <FormField label="Excerpt" htmlFor="post-excerpt" count={[form.excerpt.length, 500]} hint="A short teaser for cards and search results.">
              <Textarea id="post-excerpt" value={form.excerpt} onChange={(e) => setField('excerpt', e.target.value)} maxLength={500} rows={3} />
            </FormField>
            <FormField label="Tags" hint="Press Enter or comma to add one.">
              <TagInput value={form.tags} onChange={(tags) => setField('tags', tags)} />
            </FormField>
            <FormField label="Cover image">
              {coverUrl ? (
                <>
                  <img src={coverUrl} alt="Current cover" className="aspect-video w-full rounded-lg bg-muted object-cover" />
                  <div className="flex gap-2">
                    <Button onClick={() => setCoverPickerOpen(true)}>Change</Button>
                    <Button variant="ghost" onClick={() => setField('coverKey', null)}>
                      Remove
                    </Button>
                  </div>
                </>
              ) : (
                <Button className="self-start" onClick={() => setCoverPickerOpen(true)}>
                  <ImagePlus />
                  Choose a cover
                </Button>
              )}
            </FormField>
          </Section>

          <Section title="Search and sharing" description="Optional. Empty uses the title and excerpt." className="md:max-xl:col-span-2">
            <FormField label="Title" htmlFor="post-seo-title" count={[form.seoTitle.length, 60]}>
              <Input id="post-seo-title" value={form.seoTitle} onChange={(e) => setField('seoTitle', e.target.value)} placeholder={form.title || 'Same as the post title'} maxLength={200} />
            </FormField>
            <FormField label="Description" htmlFor="post-seo-desc" count={[form.seoDescription.length, 160]}>
              <Textarea id="post-seo-desc" value={form.seoDescription} onChange={(e) => setField('seoDescription', e.target.value)} placeholder="One or two sentences" maxLength={300} rows={3} />
            </FormField>
            <SearchPreview path={`radityaharya.com › blog › ${previewSlug}`} title={seoTitleValue} description={seoDescValue} />
          </Section>
        </div>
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
          title="History"
          description="Earlier versions of the title and text. One is kept each time you edit them."
        >
          {revisionsLoading ? (
            <p className="p-5 text-sm text-muted-foreground">Loading…</p>
          ) : revisions.length === 0 ? (
            <EmptyState icon={History} title="No earlier versions yet">
              The first one is saved the next time you change the title or text.
            </EmptyState>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
              <ul className="flex max-h-48 shrink-0 flex-col gap-0.5 overflow-y-auto border-b border-border bg-panel p-2 sm:max-h-none sm:w-52 sm:border-r sm:border-b-0">
                {revisions.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedRevId(r.id)}
                      aria-current={selectedRevId === r.id ? 'true' : undefined}
                      className={cn('w-full cursor-pointer rounded-md px-3 py-2 text-left transition-colors hover:bg-muted/60 touch:min-h-11', selectedRevId === r.id && 'bg-muted hover:bg-muted')}
                    >
                      <span className="block text-sm font-medium">
                        <LocalTime ms={r.createdAt} format={{ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }} />
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">{r.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
                  {revision ? (
                    <>
                      <h3 className="type-sub text-base">{revision.title}</h3>
                      <pre className="mt-3 font-mono text-[13px] leading-6 break-words whitespace-pre-wrap">{revision.body}</pre>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {selectedRevId === null ? 'Pick a version to read it.' : revisionLoading ? 'Loading…' : 'This version could not be loaded.'}
                    </p>
                  )}
                </div>
                <DialogFooter>
                  <p className="mr-auto text-xs text-muted-foreground">Puts it in the editor. Nothing changes until you save.</p>
                  <Button variant="ink" disabled={!revision} onClick={restoreRevision}>
                    <RotateCcw />
                    Restore
                  </Button>
                </DialogFooter>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <LeaveGuard when={() => dirtyRef.current} />
    </AdminPage>
  )
}

export default PostEditor
