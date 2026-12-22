import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, ExternalLink, Loader2, Plus, Trash2 } from 'lucide-react'
import { cloneElement, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { Button, buttonVariants } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { SelectContent, SelectItem, SelectRoot, SelectTrigger, SelectValue } from '#/components/ui/select'
import { Textarea } from '#/components/ui/textarea'
import { useToast } from '#/components/ui/toast'
import { adminAboutQuery, qk } from '#/lib/queries'
import { ABOUT_ICONS, ABOUT_TONES, type AboutContent } from '#/lib/types'
import { cn } from '#/lib/utils'
import { adminSaveAbout } from '#/server/fns/site'
import { FormField, LeaveGuard, SaveBar, Section, SectionNav } from './kit'
import { errorMessage } from './utils'

const NAV = [
  { id: 'intro', label: 'Intro' },
  { id: 'facts', label: 'Facts' },
  { id: 'what', label: 'What I do' },
  { id: 'experience', label: 'Experience' },
  { id: 'tools', label: 'Tools' },
  { id: 'search', label: 'Search and sharing' },
]

/** A FormField that ties its label to the one control inside it. */
function Field({ label, hint, className, count, children }: { label: string; hint?: string; className?: string; count?: [number, number]; children: ReactElement<{ id?: string }> }) {
  const id = useId()
  return (
    <FormField label={label} htmlFor={id} hint={hint} className={className} count={count}>
      {cloneElement(children, { id })}
    </FormField>
  )
}

function Choice<T extends string>({ id, value, options, onChange, tones }: { id?: string; value: T; options: readonly T[]; onChange: (v: T) => void; tones?: Record<string, { name: string; className: string }> }) {
  const dot = (v: string) => (tones ? <span aria-hidden className={cn('size-3 shrink-0 rounded-full', tones[v]?.className)} /> : null)
  const name = (v: string) => tones?.[v]?.name ?? v
  return (
    <SelectRoot<T> value={value} onValueChange={(v) => v && onChange(v)}>
      <SelectTrigger id={id} className="w-full">
        <span className="flex min-w-0 items-center gap-2 capitalize">
          {dot(value)}
          <SelectValue>{(v) => name(String(v))}</SelectValue>
        </span>
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o} value={o}>
            <span className="flex items-center gap-2 capitalize">
              {dot(o)}
              {name(o)}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </SelectRoot>
  )
}

/** One entry in a repeating list: its fields, then move and remove. */
function Row({ children, className, ...controls }: { children: ReactNode; className?: string } & Parameters<typeof RowControls>[0]) {
  return (
    <li className="flex flex-col gap-3 border-t border-border px-4 py-4 sm:flex-row sm:items-start sm:gap-2 sm:px-5">
      <div className={cn('grid min-w-0 flex-1 gap-3', className)}>{children}</div>
      <RowControls {...controls} />
    </li>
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
  const name = `${label} ${index + 1}`
  return (
    <div className="flex shrink-0 justify-end sm:mt-[26px] sm:h-10 sm:items-center">
      <Button type="button" variant="ghost" size="icon" aria-label={`Move ${name} up`} title="Move up" disabled={index === 0} onClick={() => onMove(index - 1)}>
        <ArrowUp />
      </Button>
      <Button type="button" variant="ghost" size="icon" aria-label={`Move ${name} down`} title="Move down" disabled={index === count - 1} onClick={() => onMove(index + 1)}>
        <ArrowDown />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="text-muted-foreground hover:bg-destructive-soft hover:text-destructive-text"
        aria-label={`Remove ${name}`}
        title="Remove"
        onClick={onRemove}
      >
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

function AddRow({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <div className="border-t border-border px-4 py-3 sm:px-5">
      <Button type="button" size="sm" onClick={onClick} disabled={disabled}>
        <Plus />
        {children}
      </Button>
    </div>
  )
}

const TONES = {
  aqua: { name: 'Aqua', className: 'bg-aqua' },
  brand: { name: 'Lime', className: 'bg-brand' },
  lilac: { name: 'Lilac', className: 'bg-lilac' },
  peach: { name: 'Peach', className: 'bg-peach' },
}

export function AboutForm({ initial }: { initial: AboutContent }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [form, setForm] = useState<AboutContent>(initial)
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial))
  const dirty = JSON.stringify(form) !== baseline
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty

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
      dirtyRef.current = false
      queryClient.setQueryData(adminAboutQuery().queryKey, saved)
      void queryClient.invalidateQueries({ queryKey: qk.content })
      toast.success('About page saved', 'The public page is updated.')
    },
    onError: (err) => toast.error('Could not save', errorMessage(err)),
  })

  const submit = () => {
    if (dirty && !save.isPending) save.mutate(form)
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
    <>
      <LeaveGuard when={() => dirtyRef.current} />
      <div className="mt-6 flex items-start gap-10">
        <form
          id="about-form"
          noValidate
          className="flex min-w-0 flex-1 flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <Section id="intro" title="Intro" description="The top of the page.">
            <div className="grid gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
              <Field label="Badge">
                <Input value={form.badge} onChange={(e) => set('badge', e.target.value)} />
              </Field>
              <Field label="Headline">
                <Input value={form.headline} onChange={(e) => set('headline', e.target.value)} />
              </Field>
            </div>
            <Field label="Intro" hint="Markdown works here: **bold**, [links](https://…) and lists.">
              <Textarea rows={9} value={form.intro} onChange={(e) => set('intro', e.target.value)} />
            </Field>
            {(
              [
                ['primaryCta', 'Main button', '/contact or https://…'],
                ['secondaryCta', 'Second button', '/projects or https://…'],
              ] as const
            ).map(([key, title, href]) => (
              <div key={key} className="grid gap-4 sm:grid-cols-2">
                <Field label={`${title} label`} hint="Leave empty to hide it.">
                  <Input value={form[key].label} onChange={(e) => set(key, { ...form[key], label: e.target.value })} />
                </Field>
                <Field label={`${title} link`}>
                  <Input value={form[key].href} placeholder={href} onChange={(e) => set(key, { ...form[key], href: e.target.value })} />
                </Field>
              </div>
            ))}
          </Section>

          <Section id="facts" title="Facts" description="Short label and value pairs next to the portrait." flush>
            <ul>
              {form.facts.map((f, i) => (
                <Row
                  key={i}
                  className="grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:grid-cols-[10rem_minmax(0,1fr)]"
                  index={i}
                  count={form.facts.length}
                  label="fact"
                  onMove={(to) => set('facts', move(form.facts, i, to))}
                  onRemove={() => set('facts', form.facts.filter((_, j) => j !== i))}
                >
                  <Field label="Label">
                    <Input value={f.label} onChange={(e) => patch('facts', i, { label: e.target.value })} />
                  </Field>
                  <Field label="Value">
                    <Input value={f.value} onChange={(e) => patch('facts', i, { value: e.target.value })} />
                  </Field>
                </Row>
              ))}
            </ul>
            <AddRow onClick={() => set('facts', [...form.facts, { label: '', value: '' }])}>Add fact</AddRow>
          </Section>

          <Section id="what" title="What I do" description="Up to six cards, each with an icon." flush>
            <div className="px-4 pt-1 pb-4 sm:px-5">
              <Field label="Heading on the page">
                <Input value={form.whatTitle} onChange={(e) => set('whatTitle', e.target.value)} />
              </Field>
            </div>
            <ul>
              {form.what.map((w, i) => (
                <Row
                  key={i}
                  className="grid-cols-2 sm:grid-cols-[minmax(0,1fr)_8.5rem_8.5rem]"
                  index={i}
                  count={form.what.length}
                  label="card"
                  onMove={(to) => set('what', move(form.what, i, to))}
                  onRemove={() => set('what', form.what.filter((_, j) => j !== i))}
                >
                  <Field label="Title" className="col-span-2 sm:col-span-1">
                    <Input value={w.title} onChange={(e) => patch('what', i, { title: e.target.value })} />
                  </Field>
                  <Field label="Icon">
                    <Choice value={w.icon} options={ABOUT_ICONS} onChange={(icon) => patch('what', i, { icon })} />
                  </Field>
                  <Field label="Tile colour">
                    <Choice value={w.tone} options={ABOUT_TONES} tones={TONES} onChange={(tone) => patch('what', i, { tone })} />
                  </Field>
                  <Field label="Description" className="col-span-full">
                    <Textarea rows={2} value={w.body} onChange={(e) => patch('what', i, { body: e.target.value })} />
                  </Field>
                </Row>
              ))}
            </ul>
            <AddRow disabled={form.what.length >= 6} onClick={() => set('what', [...form.what, { icon: 'code', tone: 'aqua', title: '', body: '' }])}>
              {form.what.length >= 6 ? 'Six is the limit' : 'Add card'}
            </AddRow>
          </Section>

          <Section id="experience" title="Experience" description="Newest first. With no rows, the page skips this section." flush>
            <div className="px-4 pt-1 pb-4 sm:px-5">
              <Field label="Heading on the page">
                <Input value={form.experienceTitle} onChange={(e) => set('experienceTitle', e.target.value)} />
              </Field>
            </div>
            <ul>
              {form.experience.map((x, i) => (
                <Row
                  key={i}
                  className="sm:grid-cols-[11rem_minmax(0,1fr)_minmax(0,1fr)]"
                  index={i}
                  count={form.experience.length}
                  label="row"
                  onMove={(to) => set('experience', move(form.experience, i, to))}
                  onRemove={() => set('experience', form.experience.filter((_, j) => j !== i))}
                >
                  <Field label="Period">
                    <Input value={x.period} placeholder="2024 – now" onChange={(e) => patch('experience', i, { period: e.target.value })} />
                  </Field>
                  <Field label="Role">
                    <Input value={x.role} onChange={(e) => patch('experience', i, { role: e.target.value })} />
                  </Field>
                  <Field label="Where">
                    <Input value={x.org} onChange={(e) => patch('experience', i, { org: e.target.value })} />
                  </Field>
                </Row>
              ))}
            </ul>
            <AddRow onClick={() => set('experience', [...form.experience, { period: '', role: '', org: '' }])}>Add row</AddRow>
          </Section>

          <Section id="tools" title="Tools">
            <Field label="Heading on the page">
              <Input value={form.toolsTitle} onChange={(e) => set('toolsTitle', e.target.value)} />
            </Field>
            <Field label="Tools" hint="One per line.">
              <Textarea rows={6} value={form.tools.join('\n')} onChange={(e) => set('tools', e.target.value.split('\n'))} />
            </Field>
          </Section>

          <Section id="search" title="Search and sharing" description="The title and description search engines and link previews show.">
            <Field label="Title">
              <Input value={form.seoTitle} onChange={(e) => set('seoTitle', e.target.value)} />
            </Field>
            <Field label="Description" count={[form.seoDescription.length, 300]}>
              <Textarea rows={2} maxLength={300} value={form.seoDescription} onChange={(e) => set('seoDescription', e.target.value)} />
            </Field>
          </Section>
        </form>
        <SectionNav items={NAV} />
      </div>

      <SaveBar state={save.isPending ? 'saving' : dirty ? (save.isError ? 'error' : 'dirty') : 'saved'} saved="All changes saved">
        <a href="/about" target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'ghost' })}>
          <ExternalLink />
          View page
        </a>
        <Button type="submit" form="about-form" variant="primary" disabled={!dirty || save.isPending} title="Save (⌘S)">
          {save.isPending ? <Loader2 className="animate-spin" /> : null}
          Save
        </Button>
      </SaveBar>
    </>
  )
}
