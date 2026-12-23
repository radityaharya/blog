import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from '@tanstack/react-form'
import { ArrowDown, ArrowUp, ExternalLink, Loader2, Plus, Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Button, buttonVariants } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Textarea } from '#/components/ui/textarea'
import { useToast } from '#/components/ui/toast'
import { qk, settingsQuery } from '#/lib/queries'
import type { SiteSettings } from '#/lib/types'
import { adminSaveSettings } from '#/server/fns/site'
import { FormField, hintClass, LeaveGuard, SaveBar, Section, SectionNav, ToggleRow } from './kit'
import { errorMessage } from './utils'

const NAV = [
  { id: 'identity', label: 'Site identity' },
  { id: 'hero', label: 'Hero' },
  { id: 'contact', label: 'Contact' },
  { id: 'social', label: 'Social links' },
  { id: 'features', label: 'Features' },
  { id: 'now', label: 'Now' },
  { id: 'integrations', label: 'Connections' },
  { id: 'ask', label: 'Ask' },
  { id: 'ai-usage', label: 'AI usage' },
  { id: 'passkeys', label: 'Passkeys' },
  { id: 'password', label: 'Password' },
]

/** What a text field needs from TanStack Form, whichever setting it edits. */
interface TextFieldApi {
  state: { value: string; meta: { errors: readonly unknown[] } }
  handleChange: (value: string) => void
  handleBlur: () => void
}

/** Value, handlers and error wiring for an <Input> or <Textarea>. */
function bind(field: TextFieldApi, id: string) {
  const invalid = errorText(field.state.meta.errors) ? true : undefined
  return {
    id,
    value: field.state.value,
    onChange: (e: { target: { value: string } }) => field.handleChange(e.target.value),
    onBlur: field.handleBlur,
    'aria-invalid': invalid,
    'aria-describedby': invalid && `${id}-error`,
  }
}

const max = (n: number) => ({
  onChange: ({ value }: { value: string }) => (value.trim().length > n ? `Keep it under ${n} characters` : undefined),
})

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

function validateEmail(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return 'Email is required'
  if (trimmed.length > 200) return 'Keep it under 200 characters'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return 'Enter a valid email address'
  return undefined
}

function validateSocialLabel(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return 'Label is required'
  if (trimmed.length > 40) return 'Keep it under 40 characters'
  return undefined
}

function validateSocialHref(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return 'URL is required'
  if (trimmed.length > 300) return 'URL is too long'
  try {
    const url = new URL(trimmed)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'Use an http:// or https:// URL'
  } catch {
    return 'Enter a valid URL like https://example.com'
  }
  return undefined
}

function snapshot(values: SiteSettings) {
  return JSON.stringify([
    values.name,
    values.tagline,
    values.heroTitle,
    values.heroBody,
    values.heroPrimaryCta.label,
    values.heroPrimaryCta.href,
    values.heroSecondaryCta.label,
    values.heroSecondaryCta.href,
    values.location,
    values.email,
    values.now,
    values.blogEnabled,
    values.cursorsEnabled,
    values.trackingEnabled,
    values.socials.map((social) => [social.label, social.href]),
  ])
}

/** `children` are sections that save on their own (the connected accounts), so they sit outside the form. */
export function SettingsForm({ initial, children }: { initial: SiteSettings; children?: ReactNode }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const uid = useId()
  const [baseline, setBaseline] = useState<SiteSettings>(() => ({
    ...initial,
    socials: initial.socials.map((social) => ({ ...social })),
  }))
  const baselineRef = useRef(baseline)
  baselineRef.current = baseline

  const saveMutation = useMutation({
    mutationFn: (values: SiteSettings) => adminSaveSettings({ data: values }),
    onMutate: async (values) => {
      await queryClient.cancelQueries({ queryKey: settingsQuery().queryKey })
      const prev = queryClient.getQueryData<SiteSettings>(settingsQuery().queryKey)
      queryClient.setQueryData(settingsQuery().queryKey, values)
      return { prev }
    },
    onError: (err, _values, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(settingsQuery().queryKey, ctx.prev)
      toast.error('Could not save settings', errorMessage(err))
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(settingsQuery().queryKey, saved)
      toast.success('Settings saved', 'The public site reflects your changes now.')
    },
    onSettled: () => {
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.admin }),
        queryClient.invalidateQueries({ queryKey: qk.content }),
      ])
    },
  })

  async function saveSettings(value: SiteSettings): Promise<SiteSettings | null> {
    const payload: SiteSettings = {
      name: value.name.trim(),
      tagline: value.tagline.trim(),
      heroTitle: value.heroTitle.trim(),
      heroBody: value.heroBody.trim(),
      heroPrimaryCta: { label: value.heroPrimaryCta.label.trim(), href: value.heroPrimaryCta.href.trim() },
      heroSecondaryCta: { label: value.heroSecondaryCta.label.trim(), href: value.heroSecondaryCta.href.trim() },
      location: value.location.trim(),
      email: value.email.trim(),
      socials: value.socials.map((social) => ({ label: social.label.trim(), href: social.href.trim() })),
      now: value.now,
      blogEnabled: value.blogEnabled,
      cursorsEnabled: value.cursorsEnabled,
      trackingEnabled: value.trackingEnabled,
    }
    try {
      return await saveMutation.mutateAsync(payload)
    } catch {
      return null
    }
  }

  const form = useForm({
    defaultValues: baseline,
    onSubmit: async ({ value, formApi }) => {
      const saved = await saveSettings(value)
      if (!saved) return
      setBaseline(saved)
      formApi.reset(saved)
    },
    onSubmitInvalid: () => {
      toast.error('Check the marked fields', 'Fix them, then save again.')
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('#settings-form [aria-invalid="true"]')?.focus()
      })
    },
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's')) return
      e.preventDefault()
      if (saveMutation.isPending || form.state.isSubmitting) return
      if (snapshot(form.state.values) === snapshot(baselineRef.current)) return
      void form.handleSubmit()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [form, saveMutation.isPending])

  return (
    <>
      <LeaveGuard when={() => snapshot(form.state.values) !== snapshot(baselineRef.current)} />
      <div className="mt-6 flex items-start gap-10">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <form
            id="settings-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              void form.handleSubmit()
            }}
            className="flex min-w-0 flex-col gap-4"
          >
            <Section id="identity" title="Site identity" description="Used in the footer, page titles and feeds.">
              <div className="grid gap-4 sm:grid-cols-2">
                <form.Field
                  name="name"
                  validators={{ onChange: ({ value }) => (value.trim() ? max(100).onChange({ value }) : 'Name is required') }}
                >
                  {(field) => (
                    <FormField label="Name" htmlFor={`${uid}-name`} count={[field.state.value.length, 100]} error={errorText(field.state.meta.errors)}>
                      <Input {...bind(field, `${uid}-name`)} maxLength={100} autoComplete="name" />
                    </FormField>
                  )}
                </form.Field>
                <form.Field name="tagline" validators={max(200)}>
                  {(field) => (
                    <FormField
                      label="Tagline"
                      htmlFor={`${uid}-tagline`}
                      count={[field.state.value.length, 200]}
                      error={errorText(field.state.meta.errors)}
                      hint="Also the small badge above the hero headline."
                    >
                      <Input {...bind(field, `${uid}-tagline`)} maxLength={200} placeholder="Software engineer" />
                    </FormField>
                  )}
                </form.Field>
              </div>
            </Section>

            <Section id="hero" title="Hero" description="The panel at the top of the home page.">
              <form.Subscribe selector={(state) => state.values}>{(values) => <HeroPreview values={values} />}</form.Subscribe>
              <form.Field name="heroTitle" validators={max(300)}>
                {(field) => (
                  <FormField label="Headline" htmlFor={`${uid}-hero-title`} count={[field.state.value.length, 300]} error={errorText(field.state.meta.errors)}>
                    <Input {...bind(field, `${uid}-hero-title`)} maxLength={300} placeholder="I build things for the web and automate the boring parts." />
                  </FormField>
                )}
              </form.Field>
              <form.Field name="heroBody" validators={max(2000)}>
                {(field) => (
                  <FormField label="Intro" htmlFor={`${uid}-hero-body`} count={[field.state.value.length, 2000]} error={errorText(field.state.meta.errors)}>
                    <Textarea {...bind(field, `${uid}-hero-body`)} rows={3} maxLength={2000} placeholder="Who you are and what you do, in a sentence or two." />
                  </FormField>
                )}
              </form.Field>
              {(
                [
                  ['heroPrimaryCta', 'Main button', 'See my work', '/projects or https://…'],
                  ['heroSecondaryCta', 'Second button', 'About me', '/about or https://…'],
                ] as const
              ).map(([group, title, label, href]) => (
                <div key={group} className="grid gap-4 sm:grid-cols-2">
                  <form.Field name={`${group}.label`}>
                    {(field) => (
                      <FormField label={`${title} label`} htmlFor={`${uid}-${group}-label`} count={[field.state.value.length, 60]} hint="Leave empty to hide it.">
                        <Input {...bind(field, `${uid}-${group}-label`)} maxLength={60} placeholder={label} />
                      </FormField>
                    )}
                  </form.Field>
                  <form.Field name={`${group}.href`}>
                    {(field) => (
                      <FormField label={`${title} link`} htmlFor={`${uid}-${group}-href`}>
                        <Input {...bind(field, `${uid}-${group}-href`)} maxLength={300} placeholder={href} />
                      </FormField>
                    )}
                  </form.Field>
                </div>
              ))}
            </Section>

            <Section id="contact" title="Contact">
              <div className="grid gap-4 sm:grid-cols-2">
                <form.Field name="email" validators={{ onChange: ({ value }) => validateEmail(value) }}>
                  {(field) => (
                    <FormField label="Email" htmlFor={`${uid}-email`} error={errorText(field.state.meta.errors)} hint="Public. Shown large on the contact page.">
                      <Input {...bind(field, `${uid}-email`)} type="email" inputMode="email" maxLength={200} placeholder="you@example.com" autoComplete="email" />
                    </FormField>
                  )}
                </form.Field>
                <form.Field name="location" validators={max(100)}>
                  {(field) => (
                    <FormField
                      label="Location"
                      htmlFor={`${uid}-location`}
                      count={[field.state.value.length, 100]}
                      error={errorText(field.state.meta.errors)}
                      hint="Kept here, but no page shows it right now."
                    >
                      <Input {...bind(field, `${uid}-location`)} maxLength={100} placeholder="Indonesia" autoComplete="address-level1" />
                    </FormField>
                  )}
                </form.Field>
              </div>
            </Section>

            <form.Field name="socials" mode="array">
              {(field) => {
                const rows = field.state.value
                return (
                  <Section
                    id="social"
                    title="Social links"
                    description="In the footer and on the contact page, in this order."
                    action={rows.length >= 9 ? <span className="font-mono text-xs text-muted-foreground">{rows.length}/12</span> : null}
                  >
                    {rows.length === 0 ? <p className="text-sm text-muted-foreground">No links yet.</p> : null}
                    <ul className="flex flex-col gap-4 sm:gap-2 empty:hidden">
                      {rows.map((_, index) => (
                        <li key={index} className="flex flex-col gap-2 max-sm:border-b max-sm:border-border max-sm:pb-4 sm:flex-row sm:items-start">
                          <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]">
                            <form.Field name={`socials[${index}].label`} validators={{ onChange: ({ value }) => validateSocialLabel(value) }}>
                              {(social) => (
                                <SocialInput
                                  field={social}
                                  id={`${uid}-social-${index}-label`}
                                  placeholder="Label, like GitHub"
                                  aria-label={`Link ${index + 1} label`}
                                  maxLength={40}
                                  autoComplete="off"
                                />
                              )}
                            </form.Field>
                            <form.Field name={`socials[${index}].href`} validators={{ onChange: ({ value }) => validateSocialHref(value) }}>
                              {(social) => (
                                <SocialInput
                                  field={social}
                                  id={`${uid}-social-${index}-href`}
                                  type="url"
                                  inputMode="url"
                                  placeholder="https://…"
                                  aria-label={`Link ${index + 1} URL`}
                                  maxLength={300}
                                  autoComplete="url"
                                />
                              )}
                            </form.Field>
                          </div>
                          <div className="flex shrink-0 items-center max-sm:justify-end sm:h-10">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Move link ${index + 1} up`}
                              title="Move up"
                              disabled={index === 0}
                              onClick={() => {
                                field.moveValue(index, index - 1)
                                void form.validateAllFields('change')
                              }}
                            >
                              <ArrowUp />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Move link ${index + 1} down`}
                              title="Move down"
                              disabled={index === rows.length - 1}
                              onClick={() => {
                                field.moveValue(index, index + 1)
                                void form.validateAllFields('change')
                              }}
                            >
                              <ArrowDown />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-muted-foreground hover:bg-destructive-soft hover:text-destructive-text"
                              aria-label={`Remove link ${index + 1}`}
                              title="Remove"
                              onClick={() => {
                                field.removeValue(index)
                                void form.validateAllFields('change')
                              }}
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                    <div className="flex items-center gap-3">
                      <Button type="button" size="sm" disabled={rows.length >= 12} onClick={() => field.pushValue({ label: '', href: '' })}>
                        <Plus />
                        Add link
                      </Button>
                      {rows.length >= 12 ? <p className={hintClass}>12 is the limit.</p> : null}
                    </div>
                  </Section>
                )
              }}
            </form.Field>

            <Section id="features" title="Features" description="Turn parts of the site on or off. They change when you save." flush>
              <div className="divide-y divide-border border-t border-border">
                <form.Field name="blogEnabled">
                  {(field) => (
                    <ToggleRow
                      id={`${uid}-blog`}
                      className="px-4 py-4 sm:px-5"
                      title="Blog"
                      description="Shows Writing in the nav, home page, search, RSS and sitemap. While it is off, blog URLs return 404 and your posts are kept."
                      checked={field.state.value}
                      onCheckedChange={(checked) => field.handleChange(checked)}
                    />
                  )}
                </form.Field>
                <form.Field name="trackingEnabled">
                  {(field) => (
                    <ToggleRow
                      id={`${uid}-tracking`}
                      className="px-4 py-4 sm:px-5"
                      title="Visitor tracking"
                      description="Stores each page view with the visitor’s IP address, place, device and referrer for 90 days. Skips your own signed-in visits and browsers that send Do Not Track."
                      checked={field.state.value}
                      onCheckedChange={(checked) => field.handleChange(checked)}
                    />
                  )}
                </form.Field>
                <form.Field name="cursorsEnabled">
                  {(field) => (
                    <ToggleRow
                      id={`${uid}-cursors`}
                      className="px-4 py-4 sm:px-5"
                      title="Live cursors"
                      description="People on the same page see each other’s cursor with a random name. Desktop only, and nothing is stored."
                      checked={field.state.value}
                      onCheckedChange={(checked) => field.handleChange(checked)}
                    />
                  )}
                </form.Field>
              </div>
            </Section>

            <Section id="now" title="Now" description="A note about what you are focused on. Kept here, but no page shows it right now.">
              <form.Field
                name="now"
                validators={{ onChange: ({ value }) => (value.length > 5000 ? 'Keep it under 5000 characters' : undefined) }}
              >
                {(field) => (
                  <FormField label="Note" htmlFor={`${uid}-now`} count={[field.state.value.length, 5000]} error={errorText(field.state.meta.errors)}>
                    <Textarea {...bind(field, `${uid}-now`)} rows={4} maxLength={5000} placeholder="Currently building…" />
                  </FormField>
                )}
              </form.Field>
            </Section>
          </form>
          {children}
        </div>
        <SectionNav items={NAV} />
      </div>

      <form.Subscribe selector={(state) => state.values}>
        {(values) => {
          const dirty = snapshot(values) !== snapshot(baseline)
          const pending = saveMutation.isPending || form.state.isSubmitting
          return (
            <SaveBar state={pending ? 'saving' : dirty ? (saveMutation.isError ? 'error' : 'dirty') : 'saved'} saved="All changes saved">
              {dirty ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => {
                    form.reset(baseline)
                    toast.info('Changes discarded')
                  }}
                >
                  Discard
                </Button>
              ) : (
                <a href="/" target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'ghost' })}>
                  <ExternalLink />
                  View site
                </a>
              )}
              <Button type="submit" form="settings-form" variant="primary" disabled={!dirty || pending} title="Save (⌘S)">
                {pending ? <Loader2 className="animate-spin" /> : null}
                Save
              </Button>
            </SaveBar>
          )
        }}
      </form.Subscribe>
    </>
  )
}

function SocialInput({ field, id, ...props }: { field: TextFieldApi; id: string } & Omit<React.ComponentProps<typeof Input>, 'id'>) {
  const error = errorText(field.state.meta.errors)
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Input {...props} {...bind(field, id)} />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-destructive-text">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** The real hero at a smaller size: same panel, same type, two dots for the drawing. */
function HeroPreview({ values }: { values: SiteSettings }) {
  const primary = values.heroPrimaryCta.label.trim()
  const secondary = values.heroSecondaryCta.label.trim()
  return (
    <div role="img" aria-label="Preview of the hero" className="relative overflow-hidden rounded-xl bg-brand p-5 text-brand-foreground sm:p-6">
      <span className="inline-flex h-[22px] max-w-full items-center rounded-xs bg-[#16140F] px-2 text-[11.5px] font-semibold text-[#F5F3EE]">
        <span className="truncate">{values.tagline.trim() || 'Tagline'}</span>
      </span>
      <p className="mt-4 font-display text-[clamp(1.5rem,1.1rem+1.4vw,2.125rem)] leading-none font-bold tracking-[-0.028em] text-balance break-words">
        {values.heroTitle.trim() || 'Your headline'}
      </p>
      <p className="mt-4 line-clamp-4 max-w-[33rem] pr-0 text-sm leading-normal text-[#2e3a10] sm:pr-24">{values.heroBody.trim() || 'Your intro shows here.'}</p>
      {primary || secondary ? (
        <div className="mt-5 flex flex-wrap gap-2">
          {primary ? <span className="inline-flex h-8 items-center rounded-sm bg-[#16140F] px-3 text-xs font-semibold text-[#F5F3EE]">{primary}</span> : null}
          {secondary ? <span className="inline-flex h-8 items-center px-3 text-xs font-semibold">{secondary}</span> : null}
        </div>
      ) : null}
      <svg aria-hidden viewBox="0 0 312 312" className="absolute right-6 bottom-6 hidden w-20 sm:block">
        {[[0, 0, 72], [120, 0, 72], [240, 0, 72], [0, 120, 72], [120, 120, 192], [0, 240, 72], [120, 240, 72]].map(([x, y, w]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width={w} height="72" rx="36" fill="#16140F" />
        ))}
        <circle cx="276" cy="276" r="33" fill="none" stroke="#16140F" strokeWidth="6" />
      </svg>
    </div>
  )
}

export default SettingsForm
