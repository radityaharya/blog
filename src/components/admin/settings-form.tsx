import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from '@tanstack/react-form'
import { ArrowDown, ArrowUp, Check, Loader2, Plus, Save, Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Switch } from '#/components/ui/switch'
import { Textarea } from '#/components/ui/textarea'
import { useToast } from '#/components/ui/toast'
import { qk, settingsQuery } from '#/lib/queries'
import type { SiteSettings } from '#/lib/types'
import { adminSaveSettings } from '#/server/fns/site'
import { errorMessage } from './utils'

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

function FieldRow({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: ReactNode
  htmlFor?: string
  hint?: ReactNode
  error?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <label htmlFor={htmlFor} className="text-xs font-semibold text-text-2">
          {label}
        </label>
        {hint ? <span className="font-mono text-[10px] font-semibold text-text-3">{hint}</span> : null}
      </div>
      {children}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} role="alert" className="text-xs font-semibold text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function SettingsForm({ initial }: { initial: SiteSettings }) {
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
      toast.error('Check the highlighted fields', 'Some details need attention before saving.')
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('[data-settings-form] [aria-invalid="true"]')?.focus()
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
    <form
      data-settings-form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
      className="mt-6"
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,21rem)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-5">
          <section className="overflow-hidden rounded-lg border border-border bg-surface ">
            <header className="border-b border-border bg-surface-2 px-4 py-3">
              <h2 className="text-base leading-tight font-semibold">Site identity</h2>
              <p className="text-xs font-semibold text-text-3">Shown in the footer, page titles and feeds.</p>
            </header>
            <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
              <form.Field
                name="name"
                validators={{
                  onChange: ({ value }) =>
                    !value.trim()
                      ? 'Name is required'
                      : value.trim().length > 100
                        ? 'Keep it under 100 characters'
                        : undefined,
                }}
              >
                {(field) => {
                  const error = errorText(field.state.meta.errors)
                  const id = `${uid}-name`
                  return (
                    <FieldRow label="Name" htmlFor={id} hint={`${field.state.value.length}/100`} error={error}>
                      <Input
                        id={id}
                        value={field.state.value}
                        onChange={(e) => field.handleChange(e.target.value)}
                        onBlur={field.handleBlur}
                        maxLength={100}
                        autoComplete="name"
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? `${id}-error` : undefined}
                      />
                    </FieldRow>
                  )
                }}
              </form.Field>
              <form.Field
                name="tagline"
                validators={{
                  onChange: ({ value }) =>
                    value.trim().length > 200 ? 'Keep it under 200 characters' : undefined,
                }}
              >
                {(field) => {
                  const error = errorText(field.state.meta.errors)
                  const id = `${uid}-tagline`
                  return (
                    <FieldRow
                      label="Tagline"
                      htmlFor={id}
                      hint={`${field.state.value.length}/200`}
                      error={error}
                    >
                      <Input
                        id={id}
                        value={field.state.value}
                        onChange={(e) => field.handleChange(e.target.value)}
                        onBlur={field.handleBlur}
                        maxLength={200}
                        placeholder="Software engineer"
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? `${id}-error` : undefined}
                      />
                    </FieldRow>
                  )
                }}
              </form.Field>
            </div>
          </section>

          <section className="overflow-hidden rounded-lg border border-border bg-surface ">
            <header className="border-b border-border bg-surface-2 px-4 py-3">
              <h2 className="text-base leading-tight font-semibold">Hero</h2>
              <p className="text-xs font-semibold text-text-3">
                The big headline and intro paragraph on the home page.
              </p>
            </header>
            <div className="flex flex-col gap-4 p-4 sm:p-5">
              <form.Field
                name="heroTitle"
                validators={{
                  onChange: ({ value }) =>
                    value.trim().length > 300 ? 'Keep it under 300 characters' : undefined,
                }}
              >
                {(field) => {
                  const error = errorText(field.state.meta.errors)
                  const id = `${uid}-hero-title`
                  return (
                    <FieldRow
                      label="Hero title"
                      htmlFor={id}
                      hint={`${field.state.value.length}/300`}
                      error={error}
                    >
                      <Input
                        id={id}
                        value={field.state.value}
                        onChange={(e) => field.handleChange(e.target.value)}
                        onBlur={field.handleBlur}
                        maxLength={300}
                        placeholder="I build things for the web and automate the boring parts."
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? `${id}-error` : undefined}
                      />
                    </FieldRow>
                  )
                }}
              </form.Field>
              <form.Field
                name="heroBody"
                validators={{
                  onChange: ({ value }) =>
                    value.trim().length > 2000 ? 'Keep it under 2000 characters' : undefined,
                }}
              >
                {(field) => {
                  const error = errorText(field.state.meta.errors)
                  const id = `${uid}-hero-body`
                  return (
                    <FieldRow
                      label="Hero body"
                      htmlFor={id}
                      hint={`${field.state.value.length}/2000`}
                      error={error}
                    >
                      <Textarea
                        id={id}
                        rows={4}
                        value={field.state.value}
                        onChange={(e) => field.handleChange(e.target.value)}
                        onBlur={field.handleBlur}
                        maxLength={2000}
                        placeholder="A short intro about who you are and what you write about."
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? `${id}-error` : undefined}
                      />
                    </FieldRow>
                  )
                }}
              </form.Field>
              <div className="grid gap-4 sm:grid-cols-2">
                {(
                  [
                    ['heroPrimaryCta', 'label', 'Primary button label', 'See my work'],
                    ['heroPrimaryCta', 'href', 'Primary button link', '/projects or https://…'],
                    ['heroSecondaryCta', 'label', 'Secondary button label', 'About me'],
                    ['heroSecondaryCta', 'href', 'Secondary button link', '/about or https://…'],
                  ] as const
                ).map(([group, key, label, placeholder]) => (
                  <form.Field key={`${group}.${key}`} name={`${group}.${key}`}>
                    {(field) => {
                      const id = `${uid}-${group}-${key}`
                      return (
                        <FieldRow label={label} htmlFor={id} hint={key === 'label' ? `${field.state.value.length}/60` : undefined}>
                          <Input
                            id={id}
                            value={field.state.value}
                            onChange={(e) => field.handleChange(e.target.value)}
                            onBlur={field.handleBlur}
                            maxLength={key === 'label' ? 60 : 300}
                            placeholder={placeholder}
                          />
                        </FieldRow>
                      )
                    }}
                  </form.Field>
                ))}
              </div>
              <p className="-mt-2 text-xs font-semibold text-text-3">Leave a button label empty to hide that button.</p>
            </div>
          </section>

          <section className="overflow-hidden rounded-lg border border-border bg-surface ">
            <header className="border-b border-border bg-surface-2 px-4 py-3">
              <h2 className="text-base leading-tight font-semibold">Contact</h2>
              <p className="text-xs font-semibold text-text-3">Where you are and how people can reach you.</p>
            </header>
            <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
              <form.Field
                name="location"
                validators={{
                  onChange: ({ value }) =>
                    value.trim().length > 100 ? 'Keep it under 100 characters' : undefined,
                }}
              >
                {(field) => {
                  const error = errorText(field.state.meta.errors)
                  const id = `${uid}-location`
                  return (
                    <FieldRow label="Location" htmlFor={id} hint={`${field.state.value.length}/100`} error={error}>
                      <Input
                        id={id}
                        value={field.state.value}
                        onChange={(e) => field.handleChange(e.target.value)}
                        onBlur={field.handleBlur}
                        maxLength={100}
                        placeholder="Indonesia"
                        autoComplete="address-level1"
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? `${id}-error` : undefined}
                      />
                    </FieldRow>
                  )
                }}
              </form.Field>
              <form.Field name="email" validators={{ onChange: ({ value }) => validateEmail(value) }}>
                {(field) => {
                  const error = errorText(field.state.meta.errors)
                  const id = `${uid}-email`
                  return (
                    <FieldRow label="Email" htmlFor={id} hint="used for the footer button" error={error}>
                      <Input
                        id={id}
                        type="email"
                        inputMode="email"
                        value={field.state.value}
                        onChange={(e) => field.handleChange(e.target.value)}
                        onBlur={field.handleBlur}
                        maxLength={200}
                        placeholder="you@example.com"
                        autoComplete="email"
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? `${id}-error` : undefined}
                      />
                    </FieldRow>
                  )
                }}
              </form.Field>
            </div>
          </section>

          <form.Field name="socials" mode="array">
            {(field) => {
              const rows = field.state.value
              return (
                <section className="overflow-hidden rounded-lg border border-border bg-surface ">
                  <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-2 px-4 py-3">
                    <div>
                      <h2 className="text-base leading-tight font-semibold">Social links</h2>
                      <p className="text-xs font-semibold text-text-3">
                        Buttons in the footer. Both a label and a URL are required.
                      </p>
                    </div>
                    <span className="font-mono text-[10px] font-semibold text-text-3">{rows.length}/12</span>
                  </header>
                  <div className="flex flex-col gap-2.5 p-4 sm:p-5">
                    {rows.length === 0 ? (
                      <p className="rounded-md border border-dashed border-border bg-surface-2 px-3 py-4 text-center text-xs font-semibold text-text-2">
                        No social links yet. Add one to show it in the footer.
                      </p>
                    ) : null}
                    {rows.map((_, index) => (
                      <div
                        key={index}
                        className="flex flex-col gap-2 rounded-md border border-border bg-surface-2 p-2.5 sm:flex-row sm:items-start"
                      >
                        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]">
                          <form.Field
                            name={`socials[${index}].label`}
                            validators={{ onChange: ({ value }) => validateSocialLabel(value) }}
                          >
                            {(socialField) => {
                              const error = errorText(socialField.state.meta.errors)
                              const id = `${uid}-social-${index}-label`
                              return (
                                <div className="flex flex-col gap-1">
                                  <Input
                                    id={id}
                                    value={socialField.state.value}
                                    onChange={(e) => socialField.handleChange(e.target.value)}
                                    onBlur={socialField.handleBlur}
                                    placeholder="Label (e.g. GitHub)"
                                    aria-label={`Social link ${index + 1} label`}
                                    maxLength={40}
                                    autoComplete="off"
                                    aria-invalid={error ? true : undefined}
                                    aria-describedby={error ? `${id}-error` : undefined}
                                  />
                                  {error ? (
                                    <p id={`${id}-error`} role="alert" className="text-xs font-semibold text-danger">
                                      {error}
                                    </p>
                                  ) : null}
                                </div>
                              )
                            }}
                          </form.Field>
                          <form.Field
                            name={`socials[${index}].href`}
                            validators={{ onChange: ({ value }) => validateSocialHref(value) }}
                          >
                            {(socialField) => {
                              const error = errorText(socialField.state.meta.errors)
                              const id = `${uid}-social-${index}-href`
                              return (
                                <div className="flex flex-col gap-1">
                                  <Input
                                    id={id}
                                    type="url"
                                    inputMode="url"
                                    value={socialField.state.value}
                                    onChange={(e) => socialField.handleChange(e.target.value)}
                                    onBlur={socialField.handleBlur}
                                    placeholder="https://…"
                                    aria-label={`Social link ${index + 1} URL`}
                                    maxLength={300}
                                    autoComplete="url"
                                    aria-invalid={error ? true : undefined}
                                    aria-describedby={error ? `${id}-error` : undefined}
                                  />
                                  {error ? (
                                    <p id={`${id}-error`} role="alert" className="text-xs font-semibold text-danger">
                                      {error}
                                    </p>
                                  ) : null}
                                </div>
                              )
                            }}
                          </form.Field>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Button
                            type="button"
                            variant="default"
                            size="icon"
                            aria-label={`Move social link ${index + 1} up`}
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
                            variant="default"
                            size="icon"
                            aria-label={`Move social link ${index + 1} down`}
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
                            variant="default"
                            size="icon"
                            className="hover:bg-destructive-soft"
                            aria-label={`Remove social link ${index + 1}`}
                            title="Remove"
                            onClick={() => {
                              field.removeValue(index)
                              void form.validateAllFields('change')
                            }}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </div>
                    ))}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <p className="text-xs font-medium text-text-3">
                        Add up to 12 links; they appear in order in the footer.
                      </p>
                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        disabled={rows.length >= 12}
                        onClick={() => field.pushValue({ label: '', href: '' })}
                      >
                        <Plus />
                        Add social link
                      </Button>
                    </div>
                  </div>
                </section>
              )
            }}
          </form.Field>

          <section className="overflow-hidden rounded-lg border border-border bg-surface">
            <form.Field name="blogEnabled">
              {(field) => (
                <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                  <div>
                    <label htmlFor={`${uid}-blog`} className="text-base leading-tight font-semibold">
                      Blog
                    </label>
                    <p className="mt-1 text-xs text-text-3">
                      Show Writing in the nav, the home page, search, RSS and the sitemap. Posts are kept while it is
                      off and the blog URLs return 404.
                    </p>
                  </div>
                  <Switch
                    id={`${uid}-blog`}
                    checked={field.state.value}
                    onCheckedChange={(checked) => field.handleChange(checked)}
                  />
                </div>
              )}
            </form.Field>
          </section>

          <section className="overflow-hidden rounded-lg border border-border bg-surface">
            <form.Field name="trackingEnabled">
              {(field) => (
                <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                  <div>
                    <label htmlFor={`${uid}-tracking`} className="text-base leading-tight font-semibold">
                      Visitor tracking
                    </label>
                    <p className="mt-1 text-xs text-text-3">
                      Saves each page view with the visitor&rsquo;s IP, place, device and referrer, and shows them on the Visitors
                      page. Rows are deleted after 90 days. Your own signed-in visits and browsers that send Do Not
                      Track are skipped.
                    </p>
                  </div>
                  <Switch
                    id={`${uid}-tracking`}
                    checked={field.state.value}
                    onCheckedChange={(checked) => field.handleChange(checked)}
                  />
                </div>
              )}
            </form.Field>
          </section>

          <section className="overflow-hidden rounded-lg border border-border bg-surface">
            <form.Field name="cursorsEnabled">
              {(field) => (
                <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                  <div>
                    <label htmlFor={`${uid}-cursors`} className="text-base leading-tight font-semibold">
                      Live cursors
                    </label>
                    <p className="mt-1 text-xs text-text-3">
                      Visitors on the same page see each other's cursors, with a random name they can change. Nothing
                      is stored. Desktop only.
                    </p>
                  </div>
                  <Switch
                    id={`${uid}-cursors`}
                    checked={field.state.value}
                    onCheckedChange={(checked) => field.handleChange(checked)}
                  />
                </div>
              )}
            </form.Field>
          </section>

          <section className="overflow-hidden rounded-lg border border-border bg-surface ">
            <header className="border-b border-border bg-surface-2 px-4 py-3">
              <h2 className="text-base leading-tight font-semibold">Now</h2>
              <p className="text-xs font-semibold text-text-3">
                A short note about what you&rsquo;re focused on right now.
              </p>
            </header>
            <div className="p-4 sm:p-5">
              <form.Field
                name="now"
                validators={{
                  onChange: ({ value }) =>
                    value.length > 5000 ? 'Keep it under 5000 characters' : undefined,
                }}
              >
                {(field) => {
                  const error = errorText(field.state.meta.errors)
                  const id = `${uid}-now`
                  return (
                    <FieldRow
                      label="Now"
                      htmlFor={id}
                      hint={`${field.state.value.length}/5000`}
                      error={error}
                    >
                      <Textarea
                        id={id}
                        rows={6}
                        value={field.state.value}
                        onChange={(e) => field.handleChange(e.target.value)}
                        onBlur={field.handleBlur}
                        maxLength={5000}
                        placeholder="Currently building…"
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? `${id}-error` : undefined}
                      />
                    </FieldRow>
                  )
                }}
              </form.Field>
            </div>
          </section>
        </div>

        <aside className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-20" aria-label="Live hero preview">
          <form.Subscribe selector={(state) => state.values}>
            {(values) => <HeroPreview values={values} />}
          </form.Subscribe>
          <p className="text-xs leading-relaxed font-medium text-text-3">
            The preview updates as you type. It mirrors the lime hero panel on the home page.
          </p>
        </aside>
      </div>

      <form.Subscribe selector={(state) => state.values}>
        {(values) => {
          const dirty = snapshot(values) !== snapshot(baseline)
          const pending = saveMutation.isPending || form.state.isSubmitting
          return (
            <div className="sticky bottom-3 z-20 mt-6">
              <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-surface px-4 py-3  sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                <div
                  className="flex min-w-0 flex-1 items-center gap-2 text-xs font-semibold"
                  role="status"
                  aria-live="polite"
                >
                  {dirty ? (
                    <>
                      <span
                        className="size-2.5 shrink-0 rounded-full border border-border bg-muted"
                        aria-hidden="true"
                      />
                      <span className="truncate text-text">Unsaved changes</span>
                    </>
                  ) : (
                    <>
                      <Check className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
                      <span className="truncate text-text-2">All changes saved</span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="default"
                    size="md"
                    className="flex-1 sm:flex-none"
                    disabled={!dirty || pending}
                    onClick={() => {
                      form.reset(baseline)
                      toast.info('Changes discarded')
                    }}
                  >
                    Discard
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    className="flex-1 sm:flex-none"
                    disabled={!dirty || pending}
                  >
                    {pending ? <Loader2 className="animate-spin" /> : <Save />}
                    {pending ? 'Saving…' : 'Save changes'}
                  </Button>
                </div>
                <kbd className="hidden rounded-sm border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-text-2 sm:inline">
                  ⌘S
                </kbd>
              </div>
            </div>
          )
        }}
      </form.Subscribe>
    </form>
  )
}

function HeroPreview({ values }: { values: SiteSettings }) {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-brand p-6 text-brand-foreground">
      <span className="hero-disc -top-10 -right-10 size-40" aria-hidden="true" />
      <div className="relative">
        <span className="inline-flex h-[22px] items-center rounded-xs bg-primary px-2 text-[11.5px] font-semibold text-primary-foreground">
          {values.tagline.trim() || 'Tagline'}
        </span>
        <h2 className="mt-3 font-display text-[clamp(1.5rem,1.1rem+1.4vw,2rem)] leading-[1.02] tracking-[-0.03em] break-words">
          {values.heroTitle.trim() || 'Your hero headline'}
        </h2>
        <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-[#2e3a10]">
          {values.heroBody.trim() || 'Your hero body shows here.'}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {values.heroPrimaryCta.label.trim() ? (
            <span className="inline-flex h-8 items-center rounded-full bg-[#16140F] px-3.5 text-xs font-semibold text-[#F5F3EE]">
              {values.heroPrimaryCta.label.trim()}
            </span>
          ) : null}
          {values.heroSecondaryCta.label.trim() ? (
            <span className="inline-flex h-8 items-center rounded-full border border-[#16140F]/40 px-3.5 text-xs font-semibold">
              {values.heroSecondaryCta.label.trim()}
            </span>
          ) : null}
        </div>
        <p className="mt-4 text-xs font-medium text-[#2e3a10]">
          {[values.name.trim(), values.location.trim()].filter(Boolean).join(' · ')}
        </p>
      </div>
    </section>
  )
}

export default SettingsForm
