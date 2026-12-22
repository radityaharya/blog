import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ExternalLink } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { adminRenderMarkdown } from '#/server/fns/posts'
import { adminSavePage } from '#/server/fns/site'
import { ROOT_DOMAIN, cleanSubdomain, isValidSubdomain } from '#/lib/subdomain'
import { Button, buttonVariants } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import { useToast } from '#/components/ui/toast'
import { adminPageQuery, adminPagesQuery, pageQuery, qk } from '#/lib/queries'
import type { Page, PageSite } from '#/lib/types'
import { AffixInput, EditorBar, SearchPreview, TitleField } from './editor-parts'
import { AdminPage, Ago, FormField, LeaveGuard, Section, Status, ToggleRow } from './kit'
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

  const titleRef = useRef<HTMLTextAreaElement | null>(null)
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
    <AdminPage wide>
      <EditorBar
        state={saving ? 'saving' : saveState === 'error' ? 'error' : dirty ? 'dirty' : 'saved'}
        saved={
          <>
            {saveState === 'saved' ? 'Saved' : 'Last edited'} <Ago ms={lastSavedAt} />
          </>
        }
        status={<Status tone={form.showInNav ? 'on' : 'off'}>{form.showInNav ? 'In the site menu' : 'Not in the menu'}</Status>}
      >
        <a href={previewHref} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'ghost', className: 'touch:px-3' })} aria-label="View on the site">
          <ExternalLink />
          <span className="max-sm:hidden">View</span>
        </a>
        <Button variant="primary" onClick={() => void runSave(form, { message: 'Page saved' })} disabled={saving || !dirty} title={dirty ? 'Save (⌘S)' : 'Nothing new to save'}>
          Save
        </Button>
      </EditorBar>

      <TitleField id="page-title" label="Page title" value={form.title} onChange={(v) => setField('title', v)} error={titleError} inputRef={titleRef} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start xl:gap-5">
        <MarkdownEditor value={form.body} onChange={(body) => setField('body', body)} placeholder="Write this page" minHeight="480px" footerExtra="Changes go live when you save" />

        <div id="editor-settings" role="group" aria-label="Page settings" className="grid min-w-0 scroll-mt-20 md:scroll-mt-32 gap-4 md:max-xl:grid-cols-2 md:max-xl:items-start">
          <Section title="Address">
            <FormField label="Path" htmlFor="page-slug" hint={previewSlug !== form.slug.trim() ? `Becomes /${previewSlug}` : 'Changing it moves the page, so old links stop working.'}>
              <AffixInput id="page-slug" prefix="/" value={form.slug} onChange={(e) => setField('slug', e.target.value)} placeholder="page-address" />
            </FormField>
            <FormField label="Subdomain" htmlFor="page-subdomain" optional hint="Also serves this page on its own address. It is connected when you save.">
              <AffixInput id="page-subdomain" suffix={`.${ROOT_DOMAIN}`} value={form.subdomain} onChange={(e) => setField('subdomain', e.target.value.toLowerCase())} placeholder="vaulty" />
            </FormField>
          </Section>

          <Section title="Site menu">
            <ToggleRow id="page-nav" title="Show in the menu" description="Adds this page to the links in the site header." checked={form.showInNav} onCheckedChange={(checked) => setField('showInNav', checked)} />
            <FormField label="Position" htmlFor="page-nav-order" hint="Lower numbers come first.">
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
                className="w-24"
              />
            </FormField>
          </Section>

          <Section title="Search and sharing" className="md:max-xl:col-span-2">
            <FormField label="Description" htmlFor="page-seo-desc" count={[form.seoDescription.length, 160]}>
              <Textarea id="page-seo-desc" value={form.seoDescription} onChange={(e) => setField('seoDescription', e.target.value)} placeholder="One or two sentences" maxLength={300} rows={3} />
            </FormField>
            <SearchPreview path={`radityaharya.com › ${previewSlug}`} title={seoTitleValue} description={seoDescValue} />
          </Section>

          {form.subdomain.trim() ? (
            <PageSiteForm
              className="md:max-xl:col-span-2"
              site={form.site}
              onChange={(site) => setField('site', site)}
              fallbackName={form.title.trim() || 'Page title'}
              host={`${cleanSubdomain(form.subdomain)}.${ROOT_DOMAIN}`}
            />
          ) : null}
        </div>
      </div>

      <LeaveGuard when={() => dirtyRef.current} />
    </AdminPage>
  )
}

export default PageEditor
