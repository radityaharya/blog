import { ImagePlus, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import { mediaUrl } from '#/server/media-url'
import type { PageSite, SocialLink } from '#/lib/types'
import { FormField, hintClass, Section, ToggleRow } from './kit'
import { MediaPickerDialog } from './media-picker'

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-4 border-0 border-t border-border p-0 pt-4">
      <legend className="type-sub float-left w-full p-0 text-[15px]">{title}</legend>
      {children}
    </fieldset>
  )
}

function LinkPair({
  id,
  name,
  value,
  onChange,
  labelPlaceholder,
}: {
  id: string
  name: string
  value: SocialLink
  onChange: (v: SocialLink) => void
  labelPlaceholder: string
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-2">
      <Input
        id={id}
        aria-label={`${name} label`}
        value={value.label}
        onChange={(e) => onChange({ ...value, label: e.target.value })}
        placeholder={labelPlaceholder}
      />
      <Input
        aria-label={`${name} link`}
        value={value.href}
        onChange={(e) => onChange({ ...value, href: e.target.value })}
        placeholder="URL or #section"
      />
    </div>
  )
}

function LinkList({ name, links, onChange }: { name: string; links: SocialLink[]; onChange: (v: SocialLink[]) => void }) {
  return (
    <div className="flex flex-col gap-2">
      {links.map((l, i) => (
        <div key={i} className="flex items-center gap-1">
          <div className="min-w-0 flex-1">
            <LinkPair
              id={`${name}-${i}`}
              name={`${name} link ${i + 1}`}
              value={l}
              onChange={(v) => onChange(links.map((x, j) => (j === i ? v : x)))}
              labelPlaceholder="Label"
            />
          </div>
          <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${name} link ${i + 1}`} onClick={() => onChange(links.filter((_, j) => j !== i))}>
            <X />
          </Button>
        </div>
      ))}
      {links.length < 8 ? (
        <Button type="button" className="self-start" onClick={() => onChange([...links, { label: '', href: '' }])}>
          <Plus />
          Add link
        </Button>
      ) : null}
    </div>
  )
}

/** Mini version of the subdomain header + hero, so changes are visible without leaving the editor. */
function Preview({ site, name }: { site: PageSite; name: string }) {
  const brand = site.brand.trim() || name
  const logo = mediaUrl(site.logoKey)
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-background" role="img" aria-label="Preview of the header and hero">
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
            <span key={i} className="text-[10px] font-medium text-muted-foreground">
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
    <Section title="Site design" description={host} className={className}>
      <Preview site={site} name={fallbackName} />

      <Group title="Brand">
        <FormField label="Name" htmlFor="site-brand" hint="For the header and footer. Empty uses the page title.">
          <Input id="site-brand" value={site.brand} onChange={(e) => set('brand', e.target.value)} placeholder={fallbackName} maxLength={60} />
        </FormField>
        <FormField label="Logo" hint={logo ? undefined : 'Without one, a lime tile shows the first letter.'}>
          <div className="flex items-center gap-2">
            {logo ? <img src={logo} alt="" className="size-9 rounded-md border border-border object-cover" /> : null}
            <Button onClick={() => setPickerOpen(true)}>
              <ImagePlus />
              {logo ? 'Change' : 'Choose a logo'}
            </Button>
            {logo ? (
              <Button variant="ghost" onClick={() => set('logoKey', null)}>
                Remove
              </Button>
            ) : null}
          </div>
        </FormField>
      </Group>

      <Group title="Hero">
        <ToggleRow id="site-hero" title="Lime panel" description="Off shows the title as a plain heading." checked={site.hero} onCheckedChange={(v) => set('hero', v)} />
        <FormField label="Badge" htmlFor="site-badge" optional hint="Small label above the headline.">
          <Input id="site-badge" value={site.badge} onChange={(e) => set('badge', e.target.value)} placeholder="Open source" maxLength={60} />
        </FormField>
        <FormField label="Headline" htmlFor="site-hero-title" hint="Empty uses the page title.">
          <Input id="site-hero-title" value={site.heroTitle} onChange={(e) => set('heroTitle', e.target.value)} placeholder={fallbackName} maxLength={200} />
        </FormField>
        <FormField label="Paragraph" htmlFor="site-hero-body" hint="Empty uses the search description.">
          <Textarea id="site-hero-body" value={site.heroBody} onChange={(e) => set('heroBody', e.target.value)} rows={3} maxLength={400} />
        </FormField>
        <FormField label="Main button" hint="Also in the header. Leave the label empty to hide it.">
          <LinkPair id="site-primary" name="Main button" value={site.primaryCta} onChange={(v) => set('primaryCta', v)} labelPlaceholder="Get started" />
        </FormField>
        <FormField label="Second button">
          <LinkPair id="site-secondary" name="Second button" value={site.secondaryCta} onChange={(v) => set('secondaryCta', v)} labelPlaceholder="Source code" />
        </FormField>
      </Group>

      <Group title="Header links">
        <LinkList name="Header" links={site.nav} onChange={(v) => set('nav', v)} />
        <p className={hintClass}>#heading-id jumps to a section. /path opens that page on the main site.</p>
      </Group>

      <Group title="Footer">
        <FormField label="Text" htmlFor="site-footer-text" hint="Empty shows the year and the name.">
          <Input id="site-footer-text" value={site.footerText} onChange={(e) => set('footerText', e.target.value)} maxLength={200} />
        </FormField>
        <LinkList name="Footer" links={site.footerLinks} onChange={(v) => set('footerLinks', v)} />
        <ToggleRow id="site-attribution" title="Made by link" description="Small credit to radityaharya.com." checked={site.attribution} onCheckedChange={(v) => set('attribution', v)} />
        <ToggleRow id="site-theme" title="Theme switch" description="Light and dark toggle in the header." checked={site.themeToggle} onCheckedChange={(v) => set('themeToggle', v)} />
      </Group>

      <MediaPickerDialog open={pickerOpen} onOpenChange={setPickerOpen} onSelect={(item) => set('logoKey', item.key)} title="Choose a logo" />
    </Section>
  )
}
