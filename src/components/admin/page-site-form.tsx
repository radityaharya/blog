import { ImagePlus, Palette, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Switch } from '#/components/ui/switch'
import { Textarea } from '#/components/ui/textarea'
import { mediaUrl } from '#/server/media-url'
import type { PageSite, SocialLink } from '#/lib/types'
import { cn } from '#/lib/utils'
import { MediaPickerDialog } from './media-picker'

const label = 'text-xs font-semibold text-text-2'
const hint = 'text-[11px] font-medium text-text-3'

function Field({ id, title, hintText, children }: { id: string; title: string; hintText?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={label}>
        {title}
      </label>
      {children}
      {hintText ? <p className={hint}>{hintText}</p> : null}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-border pt-4">
      <h3 className="font-mono text-[11px] font-semibold tracking-wide text-text-3 uppercase">{title}</h3>
      {children}
    </section>
  )
}

function LinkPair({
  id,
  value,
  onChange,
  labelPlaceholder,
}: {
  id: string
  value: SocialLink
  onChange: (v: SocialLink) => void
  labelPlaceholder: string
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-2">
      <Input
        id={id}
        aria-label="Label"
        value={value.label}
        onChange={(e) => onChange({ ...value, label: e.target.value })}
        placeholder={labelPlaceholder}
        className="h-9 text-xs"
      />
      <Input
        aria-label="Link"
        value={value.href}
        onChange={(e) => onChange({ ...value, href: e.target.value })}
        placeholder="https://… or #section"
        className="h-9 font-mono text-xs"
      />
    </div>
  )
}

function LinkList({ name, links, onChange }: { name: string; links: SocialLink[]; onChange: (v: SocialLink[]) => void }) {
  return (
    <div className="flex flex-col gap-2">
      {links.map((l, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <div className="min-w-0 flex-1">
            <LinkPair
              id={`${name}-${i}`}
              value={l}
              onChange={(v) => onChange(links.map((x, j) => (j === i ? v : x)))}
              labelPlaceholder="Label"
            />
          </div>
          <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${name} link ${i + 1}`} onClick={() => onChange(links.filter((_, j) => j !== i))}>
            <Trash2 />
          </Button>
        </div>
      ))}
      {links.length < 8 ? (
        <Button type="button" variant="default" size="sm" className="self-start" onClick={() => onChange([...links, { label: '', href: '' }])}>
          <Plus />
          Add link
        </Button>
      ) : null}
    </div>
  )
}

function Toggle({ title, hintText, checked, onChange }: { title: string; hintText: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-sm font-semibold text-text">{title}</p>
        <p className={hint}>{hintText}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={title} />
    </div>
  )
}

/** Mini version of the subdomain header + hero, so changes are visible without leaving the editor. */
function Preview({ site, name }: { site: PageSite; name: string }) {
  const brand = site.brand.trim() || name
  const logo = mediaUrl(site.logoKey)
  return (
    <div className="overflow-hidden rounded-md border border-border bg-background" aria-label="Preview">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        {logo ? (
          <img src={logo} alt="" className="size-5 rounded-[5px] object-cover" />
        ) : (
          <span className="inline-flex size-5 items-center justify-center rounded-[5px] bg-brand text-[11px] font-bold text-brand-foreground">
            {brand.charAt(0).toUpperCase()}
          </span>
        )}
        <b className="font-display text-[13px] tracking-[-0.02em]">{brand}</b>
        <span className="flex-1" />
        {site.nav
          .filter((l) => l.label.trim())
          .slice(0, 3)
          .map((l, i) => (
            <span key={i} className="text-[10px] font-medium text-text-3">
              {l.label}
            </span>
          ))}
      </div>
      <div className="p-2">
        {site.hero ? (
          <div className="rounded-xl bg-brand px-3 py-4 text-brand-foreground">
            {site.badge.trim() ? <span className="inline-block rounded-xs bg-[#16140F] px-1.5 text-[9px] font-semibold text-[#F5F3EE]">{site.badge}</span> : null}
            <p className="mt-1.5 font-display text-[15px] leading-none font-bold tracking-[-0.03em]">{site.heroTitle.trim() || name}</p>
            {site.heroBody.trim() ? <p className="mt-1.5 line-clamp-2 text-[10px] leading-snug text-[#2e3a10]">{site.heroBody}</p> : null}
            <div className="mt-2 flex gap-1.5">
              {site.primaryCta.label.trim() ? <span className="rounded-sm bg-[#16140F] px-2 py-1 text-[9px] font-semibold text-[#F5F3EE]">{site.primaryCta.label}</span> : null}
              {site.secondaryCta.label.trim() ? <span className="px-1 py-1 text-[9px] font-semibold text-[#16140F]">{site.secondaryCta.label}</span> : null}
            </div>
          </div>
        ) : (
          <p className="px-1 py-2 font-display text-[15px] leading-none font-bold tracking-[-0.03em]">{site.heroTitle.trim() || name}</p>
        )}
      </div>
    </div>
  )
}

export function PageSiteForm({
  site,
  onChange,
  fallbackName,
  host,
  className,
}: {
  site: PageSite
  onChange: (site: PageSite) => void
  fallbackName: string
  host: string
  className?: string
}) {
  const [pickerOpen, setPickerOpen] = useState(false)
  const set = <K extends keyof PageSite>(key: K, value: PageSite[K]) => onChange({ ...site, [key]: value })
  const logo = mediaUrl(site.logoKey)

  return (
    <div className={cn('overflow-hidden rounded-lg border border-border bg-surface', className)}>
      <div className="flex items-center gap-2 border-b border-border bg-surface-2 px-4 py-3">
        <Palette className="size-4 text-text-2" aria-hidden="true" />
        <h2 className="text-sm font-semibold">Site design</h2>
        <span className="ml-auto truncate font-mono text-[10px] font-medium text-text-3">{host}</span>
      </div>
      <div className="flex flex-col gap-4 p-4">
        <Preview site={site} name={fallbackName} />

        <Section title="Brand">
          <Field id="site-brand" title="Name" hintText="Shown in the header and footer. Empty uses the page title.">
            <Input id="site-brand" value={site.brand} onChange={(e) => set('brand', e.target.value)} placeholder={fallbackName} className="h-9 text-sm" maxLength={60} />
          </Field>
          <div className="flex flex-col gap-1.5">
            <span className={label}>Logo</span>
            <div className="flex items-center gap-2">
              {logo ? <img src={logo} alt="" className="size-9 rounded-md border border-border object-cover" /> : null}
              <Button type="button" variant="default" size="sm" onClick={() => setPickerOpen(true)}>
                <ImagePlus />
                {logo ? 'Change' : 'Choose from library'}
              </Button>
              {logo ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => set('logoKey', null)}>
                  <X />
                  Remove
                </Button>
              ) : null}
            </div>
            <p className={hint}>Without a logo, a lime tile shows the first letter of the name.</p>
          </div>
        </Section>

        <Section title="Hero">
          <Toggle title="Lime hero panel" hintText="Off shows the title as a plain heading." checked={site.hero} onChange={(v) => set('hero', v)} />
          <Field id="site-badge" title="Badge" hintText="Small label above the headline. Empty hides it.">
            <Input id="site-badge" value={site.badge} onChange={(e) => set('badge', e.target.value)} placeholder="Open source" className="h-9 text-sm" maxLength={60} />
          </Field>
          <Field id="site-hero-title" title="Headline" hintText="Empty uses the page title.">
            <Input id="site-hero-title" value={site.heroTitle} onChange={(e) => set('heroTitle', e.target.value)} placeholder={fallbackName} className="h-9 text-sm" maxLength={200} />
          </Field>
          <Field id="site-hero-body" title="Paragraph" hintText="Empty uses the SEO description.">
            <Textarea id="site-hero-body" value={site.heroBody} onChange={(e) => set('heroBody', e.target.value)} rows={3} maxLength={400} className="min-h-16 text-sm" />
          </Field>
          <div className="flex flex-col gap-1.5">
            <span className={label}>Main button</span>
            <LinkPair id="site-primary" value={site.primaryCta} onChange={(v) => set('primaryCta', v)} labelPlaceholder="Get started" />
            <p className={hint}>Also shown in the header. Empty label hides it.</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className={label}>Second button</span>
            <LinkPair id="site-secondary" value={site.secondaryCta} onChange={(v) => set('secondaryCta', v)} labelPlaceholder="Source code" />
          </div>
        </Section>

        <Section title="Header links">
          <LinkList name="nav" links={site.nav} onChange={(v) => set('nav', v)} />
          <p className={hint}>Use #heading-id to jump to a section. A /path opens that page on the main site.</p>
        </Section>

        <Section title="Footer">
          <Field id="site-footer-text" title="Text" hintText="Empty shows © year and the name.">
            <Input id="site-footer-text" value={site.footerText} onChange={(e) => set('footerText', e.target.value)} className="h-9 text-sm" maxLength={200} />
          </Field>
          <LinkList name="footer" links={site.footerLinks} onChange={(v) => set('footerLinks', v)} />
          <Toggle title="Made by link" hintText="Small credit to radityaharya.com." checked={site.attribution} onChange={(v) => set('attribution', v)} />
          <Toggle title="Theme switch" hintText="Light and dark toggle in the header." checked={site.themeToggle} onChange={(v) => set('themeToggle', v)} />
        </Section>
      </div>

      <MediaPickerDialog open={pickerOpen} onOpenChange={setPickerOpen} onSelect={(item) => set('logoKey', item.key)} title="Choose logo" />
    </div>
  )
}
