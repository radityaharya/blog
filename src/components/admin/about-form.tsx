import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, ExternalLink, Loader2, Plus, Save, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, buttonVariants } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import { useToast } from '#/components/ui/toast'
import { adminAboutQuery, qk } from '#/lib/queries'
import { ABOUT_ICONS, ABOUT_TONES, type AboutContent } from '#/lib/types'
import { adminSaveAbout } from '#/server/fns/site'
import { errorMessage } from './utils'

const selectClass =
  'h-10 w-full rounded-lg border border-input bg-card px-2.5 text-sm text-foreground outline-0 focus:border-ring focus:shadow-[0_0_0_3px_rgba(201,242,93,0.55)]'

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-surface">
      <header className="border-b border-border bg-surface-2 px-4 py-3">
        <h2 className="text-base leading-tight font-semibold">{title}</h2>
        {hint ? <p className="text-xs font-semibold text-text-3">{hint}</p> : null}
      </header>
      <div className="flex flex-col gap-4 p-4 sm:p-5">{children}</div>
    </section>
  )
}

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1.5 ${className ?? ''}`}>
      <span className="text-xs font-semibold text-text-2">{label}</span>
      {children}
    </label>
  )
}

function RowControls({
  index,
  count,
  onMove,
  onRemove,
  label,
}: {
  index: number
  count: number
  onMove: (to: number) => void
  onRemove: () => void
  label: string
}) {
  return (
    <div className="flex shrink-0 gap-1">
      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${label} up`} disabled={index === 0} onClick={() => onMove(index - 1)}>
        <ArrowUp />
      </Button>
      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${label} down`} disabled={index === count - 1} onClick={() => onMove(index + 1)}>
        <ArrowDown />
      </Button>
      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${label}`} onClick={onRemove}>
        <Trash2 />
      </Button>
    </div>
  )
}

function move<T>(list: T[], from: number, to: number) {
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item as T)
  return next
}

function AddButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <Button type="button" size="sm" className="self-start" onClick={onClick}>
      <Plus />
      {children}
    </Button>
  )
}

export function AboutForm({ initial }: { initial: AboutContent }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [form, setForm] = useState<AboutContent>(initial)
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial))
  const dirty = JSON.stringify(form) !== baseline

  const set = <K extends keyof AboutContent>(key: K, value: AboutContent[K]) => setForm((f) => ({ ...f, [key]: value }))
  const patch = <K extends 'facts' | 'what' | 'experience'>(key: K, i: number, change: Partial<AboutContent[K][number]>) =>
    setForm((f) => ({ ...f, [key]: f[key].map((row, j) => (j === i ? { ...row, ...change } : row)) }) as AboutContent)

  const save = useMutation({
    mutationFn: (value: AboutContent) =>
      adminSaveAbout({
        data: {
          ...value,
          tools: value.tools.map((t) => t.trim()).filter(Boolean),
          facts: value.facts.filter((f) => f.label.trim() || f.value.trim()),
          experience: value.experience.filter((e) => e.role.trim() || e.org.trim()),
          what: value.what.filter((w) => w.title.trim()),
        },
      }),
    onSuccess: (saved) => {
      setForm(saved)
      setBaseline(JSON.stringify(saved))
      queryClient.setQueryData(adminAboutQuery().queryKey, saved)
      void queryClient.invalidateQueries({ queryKey: qk.content })
      toast.success('About page saved', 'The public page is updated.')
    },
    onError: (err) => toast.error('Could not save', errorMessage(err)),
  })

  const submit = () => {
    if (!save.isPending) save.mutate(form)
  }
  const submitRef = useRef(submit)
  submitRef.current = submit
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        submitRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <form
      noValidate
      className="mt-6 flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <Section title="Intro" hint="The top of the page.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Badge">
            <Input value={form.badge} onChange={(e) => set('badge', e.target.value)} />
          </Field>
          <Field label="Headline">
            <Input value={form.headline} onChange={(e) => set('headline', e.target.value)} />
          </Field>
        </div>
        <Field label="Intro (markdown)">
          <Textarea rows={9} value={form.intro} onChange={(e) => set('intro', e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Primary button label">
            <Input value={form.primaryCta.label} onChange={(e) => set('primaryCta', { ...form.primaryCta, label: e.target.value })} />
          </Field>
          <Field label="Primary button link">
            <Input value={form.primaryCta.href} placeholder="/contact or https://…" onChange={(e) => set('primaryCta', { ...form.primaryCta, href: e.target.value })} />
          </Field>
          <Field label="Secondary button label">
            <Input value={form.secondaryCta.label} onChange={(e) => set('secondaryCta', { ...form.secondaryCta, label: e.target.value })} />
          </Field>
          <Field label="Secondary button link">
            <Input value={form.secondaryCta.href} placeholder="/projects or https://…" onChange={(e) => set('secondaryCta', { ...form.secondaryCta, href: e.target.value })} />
          </Field>
        </div>
      </Section>

      <Section title="Facts" hint="The label and value list next to the portrait.">
        {form.facts.map((f, i) => (
          <div key={i} className="flex items-end gap-2">
            <Field label="Label" className="w-36 shrink-0">
              <Input value={f.label} onChange={(e) => patch('facts', i, { label: e.target.value })} />
            </Field>
            <Field label="Value" className="min-w-0 flex-1">
              <Input value={f.value} onChange={(e) => patch('facts', i, { value: e.target.value })} />
            </Field>
            <RowControls index={i} count={form.facts.length} label="fact" onMove={(to) => set('facts', move(form.facts, i, to))} onRemove={() => set('facts', form.facts.filter((_, j) => j !== i))} />
          </div>
        ))}
        <AddButton onClick={() => set('facts', [...form.facts, { label: '', value: '' }])}>Add fact</AddButton>
      </Section>

      <Section title="What I do" hint="Cards with an icon tile. Up to six.">
        <Field label="Section title">
          <Input value={form.whatTitle} onChange={(e) => set('whatTitle', e.target.value)} />
        </Field>
        {form.what.map((w, i) => (
          <div key={i} className="flex flex-col gap-3 rounded-lg border border-border p-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_9rem_9rem]">
              <Field label="Title">
                <Input value={w.title} onChange={(e) => patch('what', i, { title: e.target.value })} />
              </Field>
              <Field label="Icon">
                <select className={selectClass} value={w.icon} onChange={(e) => patch('what', i, { icon: e.target.value as (typeof ABOUT_ICONS)[number] })}>
                  {ABOUT_ICONS.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
              <Field label="Tile colour">
                <select className={selectClass} value={w.tone} onChange={(e) => patch('what', i, { tone: e.target.value as (typeof ABOUT_TONES)[number] })}>
                  {ABOUT_TONES.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Description">
              <Textarea rows={2} value={w.body} onChange={(e) => patch('what', i, { body: e.target.value })} />
            </Field>
            <div className="self-end">
              <RowControls index={i} count={form.what.length} label="card" onMove={(to) => set('what', move(form.what, i, to))} onRemove={() => set('what', form.what.filter((_, j) => j !== i))} />
            </div>
          </div>
        ))}
        {form.what.length < 6 ? (
          <AddButton onClick={() => set('what', [...form.what, { icon: 'code', tone: 'aqua', title: '', body: '' }])}>Add card</AddButton>
        ) : null}
      </Section>

      <Section title="Experience" hint="Timeline rows, newest first. Leave empty to hide the section.">
        <Field label="Section title">
          <Input value={form.experienceTitle} onChange={(e) => set('experienceTitle', e.target.value)} />
        </Field>
        {form.experience.map((x, i) => (
          <div key={i} className="flex items-end gap-2">
            <Field label="Period" className="w-36 shrink-0">
              <Input value={x.period} placeholder="2024 – now" onChange={(e) => patch('experience', i, { period: e.target.value })} />
            </Field>
            <Field label="Role" className="min-w-0 flex-1">
              <Input value={x.role} onChange={(e) => patch('experience', i, { role: e.target.value })} />
            </Field>
            <Field label="Where" className="min-w-0 flex-1">
              <Input value={x.org} onChange={(e) => patch('experience', i, { org: e.target.value })} />
            </Field>
            <RowControls index={i} count={form.experience.length} label="row" onMove={(to) => set('experience', move(form.experience, i, to))} onRemove={() => set('experience', form.experience.filter((_, j) => j !== i))} />
          </div>
        ))}
        <AddButton onClick={() => set('experience', [...form.experience, { period: '', role: '', org: '' }])}>Add row</AddButton>
      </Section>

      <Section title="Tools" hint="Chips. One per line.">
        <Field label="Section title">
          <Input value={form.toolsTitle} onChange={(e) => set('toolsTitle', e.target.value)} />
        </Field>
        <Field label="Tools">
          <Textarea rows={6} value={form.tools.join('\n')} onChange={(e) => set('tools', e.target.value.split('\n'))} />
        </Field>
      </Section>

      <Section title="Search" hint="Used for the page title and description in search results.">
        <Field label="Title">
          <Input value={form.seoTitle} onChange={(e) => set('seoTitle', e.target.value)} />
        </Field>
        <Field label="Description">
          <Textarea rows={2} maxLength={300} value={form.seoDescription} onChange={(e) => set('seoDescription', e.target.value)} />
        </Field>
      </Section>

      <div className="sticky bottom-4 flex items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3">
        <span className="font-mono text-xs font-semibold text-text-3">{dirty ? 'Unsaved changes' : 'Saved'}</span>
        <div className="flex gap-2">
          <a href="/about" target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'default', size: 'sm' })}>
            <ExternalLink />
            View on site
          </a>
          <Button type="submit" variant="primary" size="sm" disabled={!dirty || save.isPending} title="Save (⌘S)">
            {save.isPending ? <Loader2 className="animate-spin" /> : <Save />}
            Save
          </Button>
        </div>
      </div>
    </form>
  )
}
