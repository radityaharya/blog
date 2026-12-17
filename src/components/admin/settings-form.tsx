import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from '@tanstack/react-form'
import { ArrowDown, ArrowUp, Check, Loader2, Plus, Save, Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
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
    values.location,
    values.email,
    values.now,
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
        <label htmlFor={htmlFor} className="text-xs font-black text-text-2">
          {label}
        </label>
        {hint ? <span className="font-mono text-[10px] font-bold text-text-3">{hint}</span> : null}
      </div>
      {children}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-error` : undefined} role="alert" className="text-xs font-bold text-danger">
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
      location: value.location.trim(),
      email: value.email.trim(),
      socials: value.socials.map((social) => ({ label: social.label.trim(), href: social.href.trim() })),
      now: value.now,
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
          <section className="overflow-hidden rounded-lg border-2 border-line bg-surface shadow-pop-2">
            <header className="border-b-2 border-line bg-surface-2 px-4 py-3">
              <h2 className="text-base leading-tight font-black">Site identity</h2>
              <p className="text-xs font-bold text-text-3">Shown in the footer, page titles and feeds.</p>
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

          <section className="overflow-hidden rounded-lg border-2 border-line bg-surface shadow-pop-2">
            <header className="border-b-2 border-line bg-surface-2 px-4 py-3">
              <h2 className="text-base leading-tight font-black">Hero</h2>
              <p className="text-xs font-bold text-text-3">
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
            </div>
          </section>

          <section className="overflow-hidden rounded-lg border-2 border-line bg-surface shadow-pop-2">
            <header className="border-b-2 border-line bg-surface-2 px-4 py-3">
              <h2 className="text-base leading-tight font-black">Contact</h2>
              <p className="text-xs font-bold text-text-3">Where you are and how people can reach you.</p>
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
                <section className="overflow-hidden rounded-lg border-2 border-line bg-surface shadow-pop-2">
                  <header className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-line bg-surface-2 px-4 py-3">
                    <div>
                      <h2 className="text-base leading-tight font-black">Social links</h2>
                      <p className="text-xs font-bold text-text-3">
                        Buttons in the footer. Both a label and a URL are required.
                      </p>
                    </div>
                    <span className="font-mono text-[10px] font-bold text-text-3">{rows.length}/12</span>
                  </header>
                  <div className="flex flex-col gap-2.5 p-4 sm:p-5">
                    {rows.length === 0 ? (
                      <p className="rounded-md border-2 border-dashed border-line bg-surface-2 px-3 py-4 text-center text-xs font-bold text-text-2">
                        No social links yet. Add one to show it in the footer.
                      </p>
                    ) : null}
                    {rows.map((_, index) => (
                      <div
                        key={index}
                        className="flex flex-col gap-2 rounded-md border-2 border-line bg-surface-2 p-2.5 sm:flex-row sm:items-start"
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
                                    <p id={`${id}-error`} role="alert" className="text-xs font-bold text-danger">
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
                                    <p id={`${id}-error`} role="alert" className="text-xs font-bold text-danger">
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
                            className="hover:bg-red"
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

          <section className="overflow-hidden rounded-lg border-2 border-line bg-surface shadow-pop-2">
            <header className="border-b-2 border-line bg-surface-2 px-4 py-3">
              <h2 className="text-base leading-tight font-black">Now</h2>
              <p className="text-xs font-bold text-text-3">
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
            The preview updates as you type. One word in the hero title gets the tangerine sticker, matching the
            home page hero.
          </p>
        </aside>
      </div>

      <form.Subscribe selector={(state) => state.values}>
        {(values) => {
          const dirty = snapshot(values) !== snapshot(baseline)
          const pending = saveMutation.isPending || form.state.isSubmitting
          return (
            <div className="sticky bottom-3 z-20 mt-6">
              <div className="flex flex-col gap-2.5 rounded-lg border-2 border-line bg-surface px-4 py-3 shadow-pop-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                <div
                  className="flex min-w-0 flex-1 items-center gap-2 text-xs font-bold"
                  role="status"
                  aria-live="polite"
                >
                  {dirty ? (
                    <>
                      <span
                        className="size-2.5 shrink-0 rounded-full border-2 border-line bg-accent"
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
                <kbd className="hidden rounded-sm border-2 border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] font-bold text-text-2 sm:inline">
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
  const socials = values.socials.filter((social) => social.label.trim() || social.href.trim())
  return (
    <section className="overflow-hidden rounded-lg border-[3px] border-line bg-hero text-ink shadow-[6px_6px_0_var(--shadow)] dark:text-paper">
      <div className="relative isolate overflow-hidden px-5 py-6">
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-1/2 opacity-80 [--pat-ink:var(--hero-dots)] halftone [mask-image:linear-gradient(to_right,black,transparent)]"
          aria-hidden="true"
        />
        <div className="relative">
          <p className="font-pixel text-[10px] leading-none text-ink/70 dark:text-paper/70">live preview</p>
          <h2 className="mt-3 font-display text-[clamp(1.35rem,1.05rem+1.4vw,1.85rem)] leading-[1.15] font-normal tracking-[-0.01em] break-words">
            <PreviewHeadline text={values.heroTitle.trim()} />
          </h2>
          <p className="mt-3 line-clamp-4 text-sm leading-relaxed font-bold text-[color:var(--hero-text-2)]">
            {values.heroBody.trim() || 'Your hero body shows here.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t-2 border-line/20 pt-3 text-xs font-bold">
            <span className="font-display text-sm leading-none font-normal">
              {values.name.trim() || 'Your name'}
            </span>
            {values.tagline.trim() ? (
              <>
                <span aria-hidden="true" className="opacity-50">
                  ·
                </span>
                <span>{values.tagline.trim()}</span>
              </>
            ) : null}
            {values.location.trim() ? (
              <>
                <span aria-hidden="true" className="opacity-50">
                  ·
                </span>
                <span>{values.location.trim()}</span>
              </>
            ) : null}
          </div>
          {socials.length > 0 ? (
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {socials.map((social, index) => (
                <li
                  key={`${social.href}-${index}`}
                  className="max-w-full truncate rounded-full border-2 border-line bg-surface px-2.5 py-0.5 text-[11px] font-black text-text"
                >
                  {social.label.trim() || social.href.trim()}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </section>
  )
}

function PreviewHeadline({ text }: { text: string }) {
  const words = text.split(/\s+/).filter(Boolean)
  if (!words.length) {
    return <span className="opacity-60">Your hero headline</span>
  }
  const picked = words.findIndex((word) => /^boring/i.test(word))
  const stickerIndex = picked >= 0 ? picked : words.length - 2
  return (
    <>
      {words.map((word, index) => (
        <span key={index}>
          {index === stickerIndex ? <em className="sticker mx-[0.06em] text-[0.85em] not-italic">{word}</em> : word}
          {index < words.length - 1 ? ' ' : ''}
        </span>
      ))}
      <span
        className="ml-1 inline-block h-[0.8em] w-[0.35em] translate-y-[0.08em] animate-blink bg-accent align-baseline"
        aria-hidden="true"
      />
    </>
  )
}

export default SettingsForm
