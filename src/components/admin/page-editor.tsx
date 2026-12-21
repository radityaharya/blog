import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useBlocker, useNavigate } from '@tanstack/react-router'
import { Check, CircleAlert, ExternalLink, Loader2, Save, SlidersHorizontal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { adminRenderMarkdown } from '#/server/fns/posts'
import { adminSavePage } from '#/server/fns/site'
import { ROOT_DOMAIN, cleanSubdomain, isValidSubdomain } from '#/lib/subdomain'
import { Badge } from '#/components/ui/badge'
import { Button, buttonVariants } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Switch } from '#/components/ui/switch'
import { Textarea } from '#/components/ui/textarea'
import { useToast } from '#/components/ui/toast'
import { adminPageQuery, adminPagesQuery, pageQuery, qk } from '#/lib/queries'
import type { Page, PageSite } from '#/lib/types'
import { cn, timeAgo } from '#/lib/utils'
import { ConfirmDialog } from './confirm-dialog'
import { MarkdownEditor } from './markdown-editor'
import { PageSiteForm } from './page-site-form'
import { errorMessage, slugifyClient } from './utils'

interface PageFormState {
  title: string
  slug: string
  body: string
  seoDescription: string
  showInNav: boolean
  navOrder: number
  subdomain: string
  site: PageSite
}

function toFormState(p: Page): PageFormState {
  return {
    title: p.title,
    slug: p.slug,
    body: p.body,
    seoDescription: p.seoDescription ?? '',
    showInNav: p.showInNav,
    navOrder: p.navOrder,
    subdomain: p.subdomain ?? '',
    site: p.site,
  }
}

const trimLink = (l: { label: string; href: string }) => ({ label: l.label.trim(), href: l.href.trim() })
function cleanSite(site: PageSite): PageSite {
  return {
    ...site,
    brand: site.brand.trim(),
    badge: site.badge.trim(),
    heroTitle: site.heroTitle.trim(),
    heroBody: site.heroBody.trim(),
    footerText: site.footerText.trim(),
    primaryCta: trimLink(site.primaryCta),
    secondaryCta: trimLink(site.secondaryCta),
    nav: site.nav.map(trimLink).filter((l) => l.label),
    footerLinks: site.footerLinks.map(trimLink).filter((l) => l.label),
  }
}

const snap = (f: PageFormState) => JSON.stringify(f)

function savedAgo(ms: number) {
  const diff = Math.max(0, Date.now() - ms)
  const sec = Math.floor(diff / 1000)
  if (sec < 5) return 'just now'
  if (sec < 60) return `${sec}s ago`
  return timeAgo(ms)
}

/** Sort pages the same way the server does (nav_order, title). */
function sortPages(pages: Page[]) {
  return [...pages].sort((a, b) => a.navOrder - b.navOrder || a.title.localeCompare(b.title))
}

export function PageEditor({ initial }: { initial: Page }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()

  const initialForm = toFormState(initial)
  const [form, setForm] = useState<PageFormState>(initialForm)
  const [baseline, setBaseline] = useState(() => snap(initialForm))
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [lastSavedAt, setLastSavedAt] = useState(initial.updatedAt)
  const [titleError, setTitleError] = useState(false)

  const titleRef = useRef<HTMLInputElement | null>(null)
  const formRef = useRef(form)
  formRef.current = form
  const baselineRef = useRef(baseline)
  baselineRef.current = baseline
  const dirty = snap(form) !== baseline
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty
  const savedSlugRef = useRef(initial.slug)

  const [, setTick] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setTick((v) => v + 1), 15_000)
    return () => window.clearInterval(t)
  }, [])

  const saveMutation = useMutation({
    mutationFn: async (vars: { form: PageFormState; message?: string }) => {
      const title = vars.form.title.trim()
      const slug = slugifyClient(vars.form.slug.trim() || title) || savedSlugRef.current
      const originalSlug = savedSlugRef.current
      const navOrder = Number.isFinite(vars.form.navOrder) ? Math.max(0, Math.trunc(vars.form.navOrder)) : 0
      const seoDescription = vars.form.seoDescription.trim() || null
      const subdomain = cleanSubdomain(vars.form.subdomain) || null
      const res = await adminSavePage({
        data: {
          originalSlug,
          slug,
          title,
          body: vars.form.body,
          seoDescription,
          showInNav: vars.form.showInNav,
          navOrder,
          subdomain,
          site: cleanSite(vars.form.site),
        },
      })
      return {
        originalSlug,
        res,
        payload: vars.form,
        title,
        seoDescription,
        navOrder,
        subdomain,
        message: vars.message,
      }
    },
    onSuccess: async ({ originalSlug, res, payload, title, seoDescription, navOrder, subdomain, message }) => {
      const savedAt = Date.now()
      const savedForm: PageFormState = { ...payload, slug: res.slug, subdomain: subdomain ?? '' }
      const savedSnapshot = snap(savedForm)

      savedSlugRef.current = res.slug
      if (formRef.current.slug === payload.slug) {
        setForm((prev) => (prev.slug === payload.slug ? { ...prev, slug: res.slug } : prev))
      }
      setBaseline(savedSnapshot)
      baselineRef.current = savedSnapshot
      dirtyRef.current = false
      setLastSavedAt(savedAt)
      setSaveState('saved')

      const savedPage: Page = {
        slug: res.slug,
        title,
        body: payload.body,
        seoDescription,
        showInNav: payload.showInNav,
        navOrder,
        subdomain,
        site: cleanSite(payload.site),
        updatedAt: savedAt,
      }
      queryClient.setQueryData(adminPageQuery(res.slug).queryKey, savedPage)
      queryClient.setQueryData<Page[]>(adminPagesQuery().queryKey, (old) => {
        if (!old) return old
        const rest = old.filter((p) => p.slug !== originalSlug && p.slug !== res.slug)
        return sortPages([...rest, savedPage])
      })

      // Render once so the public page cache has fresh HTML and updates instantly.
      let html = ''
      try {
        html = (await adminRenderMarkdown({ data: { body: payload.body } })).html
      } catch {
        html = ''
      }
      queryClient.setQueryData<Page>(pageQuery(res.slug).queryKey, { ...savedPage, html })

      if (res.slug !== originalSlug) {
        await navigate({ to: '/admin/pages/$slug', params: { slug: res.slug }, replace: true })
        queryClient.removeQueries({ queryKey: adminPageQuery(originalSlug).queryKey, exact: true })
        queryClient.removeQueries({ queryKey: pageQuery(originalSlug).queryKey, exact: true })
      }

      if (res.domain?.state === 'error' || res.domain?.state === 'unconfigured') {
        toast.error('Saved, but the subdomain is not live', res.domain.message ?? 'Attach it from the Cloudflare dashboard (Workers → radityaharya-v4 → Domains).')
      } else if (message) toast.success(res.domain?.state === 'attached' ? `${message}. ${subdomain}.${ROOT_DOMAIN} is attached` : message)

      void Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
    },
    onError: (err) => {
      setSaveState('error')
      toast.error('Could not save page', errorMessage(err))
    },
  })

  const savingRef = useRef(false)

  async function runSave(formToSave: PageFormState = formRef.current, opts: { message?: string } = {}) {
    if (!formToSave.title.trim()) {
      setTitleError(true)
      titleRef.current?.focus()
      toast.error('Add a title first', 'Every page needs a title before it can be saved.')
      return
    }
    if (!slugifyClient(formToSave.slug.trim() || formToSave.title.trim())) {
      toast.error('Add a slug first', 'The page URL needs at least one letter or number.')
      return
    }
    const sub = cleanSubdomain(formToSave.subdomain)
    if (sub && !isValidSubdomain(sub)) {
      toast.error('Subdomain not allowed', `"${sub}" is reserved or not a valid hostname label.`)
      return
    }
    if (savingRef.current) return
    savingRef.current = true
    setSaveState('saving')
    try {
      await saveMutation.mutateAsync({ form: formToSave, ...opts })
    } catch {
      // error state handled in onError
    } finally {
      savingRef.current = false
    }
  }
  const saveRef = useRef(runSave)
  saveRef.current = runSave

  // ⌘S / Ctrl+S saves.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void saveRef.current(formRef.current, { message: 'Page saved' })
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

  function setField<K extends keyof PageFormState>(key: K, value: PageFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
    if (key === 'title' && titleError) setTitleError(false)
  }

  const previewSlug = slugifyClient(form.slug.trim() || form.title.trim()) || initial.slug
  const previewHref = `/${previewSlug}`
  const seoTitleValue = form.title.trim() || 'Page title'
  const seoDescValue =
    form.seoDescription.trim() || 'Write a short description so readers know what this page is about.'
  const saving = saveState === 'saving'

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={form.showInNav ? 'green' : 'neutral'}>
              {form.showInNav ? 'In nav' : 'Hidden from nav'}
            </Badge>
            <span
              aria-live="polite"
              className={cn( 'inline-flex items-center gap-1.5 font-mono text-xs font-semibold',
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
                  Saved {savedAgo(lastSavedAt)}
                </>
              )}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={previewHref}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: 'default', size: 'sm' })}
          >
            <ExternalLink />
            View on site
          </a>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void runSave(form, { message: 'Page saved' })}
            disabled={saving}
            title="Save (⌘S)"
          >
            {saving ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save />}
            Save
          </Button>
        </div>
      </div>

      <div className="mt-4">
        <label htmlFor="page-title" className="sr-only">
          Page title
        </label>
        <input
          ref={titleRef}
          id="page-title"
          value={form.title}
          onChange={(e) => setField('title', e.target.value)}
          placeholder="Page title"
          aria-invalid={titleError || undefined}
          className={cn( 'w-full rounded-md border bg-surface px-3 py-2.5 font-display text-2xl leading-tight text-text  outline-none transition-shadow placeholder:text-text-3 focus: sm:text-3xl',
            titleError ? 'border-danger' : 'border-border',
          )}
        />
        {titleError ? (
          <p role="alert" className="mt-1.5 text-xs font-semibold text-danger">
            A title is required.
          </p>
        ) : null}
      </div>

      <div className="mt-5 grid gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="min-w-0">
          <MarkdownEditor
            value={form.body}
            onChange={(body) => setField('body', body)}
            placeholder="Write this page in markdown…"
            minHeight="480px"
            footerExtra={<span>⌘S saves</span>}
          />
        </div>

        <aside
          aria-label="Page settings"
          className="min-w-0 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:self-start xl:overflow-y-auto"
        >
          <div className="overflow-hidden rounded-lg border border-border bg-surface ">
            <div className="flex items-center gap-2 border-b border-border bg-surface-2 px-4 py-3">
              <SlidersHorizontal className="size-4 text-text-2" aria-hidden="true" />
              <h2 className="text-sm font-semibold">Page settings</h2>
            </div>
            <div className="flex flex-col gap-4 p-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-slug" className="text-xs font-semibold text-text-2">
                  Slug
                </label>
                <div className="flex overflow-hidden rounded-md border border-border bg-surface  focus-within:">
                  <span className="flex shrink-0 items-center border-r border-border bg-surface-2 px-2 font-mono text-[11px] font-semibold text-text-3">
                    /
                  </span>
                  <input
                    id="page-slug"
                    value={form.slug}
                    onChange={(e) => setField('slug', e.target.value)}
                    placeholder="page-slug"
                    className="h-9 min-w-0 flex-1 bg-transparent px-2 font-mono text-xs font-semibold text-text outline-none placeholder:font-medium placeholder:text-text-3"
                  />
                </div>
                <p className="font-mono text-[11px] font-medium text-text-3">radityaharya.com/{previewSlug}</p>
                <p className="text-[11px] font-medium text-text-3">
                  Saving a new slug renames the page and its URL.
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="page-seo-desc" className="text-xs font-semibold text-text-2">
                    SEO description
                  </label>
                  <span
                    className={cn( 'font-mono text-[11px] font-semibold',
                      form.seoDescription.length > 160 ? 'text-danger' : 'text-text-3',
                    )}
                  >
                    {form.seoDescription.length}/160
                  </span>
                </div>
                <Textarea
                  id="page-seo-desc"
                  value={form.seoDescription}
                  onChange={(e) => setField('seoDescription', e.target.value)}
                  placeholder="One or two sentences for search results."
                  maxLength={300}
                  rows={3}
                  className="min-h-20 text-sm"
                />
              </div>

              <div className="rounded-md border border-border bg-surface-2 p-3" aria-label="Search result preview">
                <div className="flex items-center gap-2">
                  <img
                    src="/favicon-32.png"
                    alt=""
                    width={16}
                    height={16}
                    className="size-4 rounded-full border border-border"
                  />
                  <span className="text-xs font-semibold text-text">Raditya Harya</span>
                  <span className="truncate font-mono text-[10px] font-medium text-text-3">
                    radityaharya.com › {previewSlug}
                  </span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-[15px] leading-snug font-semibold text-accent-text">
                  {seoTitleValue}
                </p>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-text-2">{seoDescValue}</p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-subdomain" className="text-xs font-semibold text-text-2">
                  Subdomain
                </label>
                <div className="flex overflow-hidden rounded-md border border-border bg-surface focus-within:">
                  <input
                    id="page-subdomain"
                    value={form.subdomain}
                    onChange={(e) => setField('subdomain', e.target.value.toLowerCase())}
                    placeholder="vaulty"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="h-9 min-w-0 flex-1 bg-transparent px-2 font-mono text-xs font-semibold text-text outline-none placeholder:font-medium placeholder:text-text-3"
                  />
                  <span className="flex shrink-0 items-center border-l border-border bg-surface-2 px-2 font-mono text-[11px] font-semibold text-text-3">
                    .{ROOT_DOMAIN}
                  </span>
                </div>
                <p className="text-[11px] font-medium text-text-3">
                  Optional. Serves this page at the root of its own hostname, and attaches it to the site automatically. Leave empty to serve it at /{previewSlug} only.
                </p>
              </div>

              <div className="h-0.5 bg-border" aria-hidden="true" />

              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-text">Show in nav</p>
                  <p className="text-[11px] font-medium text-text-3">Add this page to the header navigation.</p>
                </div>
                <Switch
                  checked={form.showInNav}
                  onCheckedChange={(checked) => setField('showInNav', checked)}
                  aria-label="Show page in navigation"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="page-nav-order" className="text-xs font-semibold text-text-2">
                  Nav order
                </label>
                <Input
                  id="page-nav-order"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={form.navOrder}
                  onChange={(e) => {
                    const n = Number(e.target.value)
                    setField('navOrder', Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0)
                  }}
                  className="h-9 font-mono text-xs"
                />
                <p className="text-[11px] font-medium text-text-3">
                  Lower numbers appear first in the nav. You can also reorder from the pages list.
                </p>
              </div>
            </div>
          </div>

          {form.subdomain.trim() ? (
            <PageSiteForm
              className="mt-5"
              site={form.site}
              onChange={(site) => setField('site', site)}
              fallbackName={form.title.trim() || 'Page title'}
              host={`${cleanSubdomain(form.subdomain)}.${ROOT_DOMAIN}`}
            />
          ) : null}
        </aside>
      </div>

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

export default PageEditor
