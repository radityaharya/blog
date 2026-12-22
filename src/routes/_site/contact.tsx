import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { settingsQuery } from '#/lib/queries'
import { Arrow, Chip, Container, Eyebrow } from '#/components/site/layout'
import { pageTop } from '#/components/site/page-header'
import { Button } from '#/components/ui/button'
import { fieldClass } from '#/components/ui/input'
import { cn } from '#/lib/utils'
import { submitForm } from '#/server/fns/forms'
import { useTurnstile } from '#/components/site/turnstile'
import { seo, pageJsonLd, ogImagePath } from '#/lib/seo'

export const Route = createFileRoute('/_site/contact')({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(settingsQuery()),
  head: () =>
    seo({
      title: 'Contact',
      description: 'Get in touch through email or social media.',
      path: '/contact',
      image: ogImagePath('site-contact'),
      jsonLd: [pageJsonLd({ title: 'Contact', description: 'Get in touch through email or social media.', path: '/contact' })],
    }),
  component: ContactPage,
})

const TOPICS = ['A project', 'A question', 'Collaboration', 'Something else']

function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block text-sm font-semibold">
      {children}
    </label>
  )
}

function ContactPage() {
  const { data: s } = useSuspenseQuery(settingsQuery())
  const [topic, setTopic] = useState(TOPICS[0]!)

  const ts = useTurnstile()
  const [shownAt] = useState(() => Date.now())
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState('')

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const text = (k: string) => String(f.get(k) ?? '').trim()
    setState('sending')
    setError('')
    try {
      const turnstile = ts.enabled ? await ts.getToken() : undefined
      if (ts.enabled && !turnstile) throw new Error('Could not verify you are human. Reload the page and try again.')
      await submitForm({
        data: {
          form: 'contact',
          page: 'contact',
          name: text('name') || undefined,
          email: text('email') || undefined,
          message: `${topic}\n\n${text('message')}`,
          website: text('website') || undefined,
          took: Date.now() - shownAt,
          turnstile: turnstile ?? undefined,
        },
      })
      setState('done')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.')
      setState('idle')
    } finally {
      ts.reset()
    }
  }


  return (
    <Container className={pageTop}>
      {/* One column on a phone: the invitation, the form, then the other places. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,35rem)] lg:grid-rows-[auto_1fr]">
        <div className="seq min-w-0">
          <Eyebrow>Contact</Eyebrow>
          <h1 className="type-page mt-6">Let&rsquo;s talk.</h1>
          <p className="type-lead mt-6 max-w-[28rem] text-muted-foreground">
            Got a project, a question, or a messy problem? Send a note and I&rsquo;ll get back to you.
          </p>
          <a href={`mailto:${s.email}`} className="group type-title mt-8 inline-flex min-h-11 max-w-full items-center no-underline">
            <span className="link-line min-w-0 [overflow-wrap:anywhere]">{s.email}</span>
          </a>
        </div>

        <div className="rise surface min-w-0 rounded-3xl p-5 [--d:120ms] sm:p-8 lg:row-span-2">
          {state === 'done' ? (
            <div className="rise flex min-h-[26rem] flex-col justify-end" role="status">
              <p className="type-section">Thanks. Got it.</p>
              <p className="type-lead mt-3 text-muted-foreground">I&rsquo;ll get back to you soon.</p>
            </div>
          ) : (
            <form onSubmit={onSubmit}>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <Label htmlFor="c-name">Name</Label>
                  <input id="c-name" name="name" required autoComplete="name" className={cn(fieldClass, 'h-12 px-3.5 text-base md:text-[15px]')} />
                </div>
                <div>
                  <Label htmlFor="c-email">Email</Label>
                  <input id="c-email" name="email" type="email" required autoComplete="email" className={cn(fieldClass, 'h-12 px-3.5 text-base md:text-[15px]')} />
                </div>
              </div>
              <fieldset className="mt-6">
                <legend className="mb-2.5 text-sm font-semibold">What is it about?</legend>
                <div className="flex flex-wrap gap-2">
                  {TOPICS.map((t) => (
                    <Chip key={t} active={topic === t} onClick={() => setTopic(t)}>
                      {t}
                    </Chip>
                  ))}
                </div>
              </fieldset>
              <div className="mt-6">
                <Label htmlFor="c-message">Message</Label>
                <textarea
                  id="c-message"
                  name="message"
                  required
                  rows={7}
                  maxLength={4900}
                  className={cn(fieldClass, 'resize-y px-3.5 py-3 text-base leading-6 md:text-[15px]')}
                />
              </div>
              <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label>
                  Website
                  <input name="website" tabIndex={-1} autoComplete="off" />
                </label>
              </div>
              <div>
                {error ? (
                  <p role="alert" className="mt-4 text-sm text-destructive-text">
                    {error}
                  </p>
                ) : null}
              </div>
              <div ref={ts.box} />
              <Button type="submit" variant="primary" size="xl" disabled={state === 'sending'} className="mt-6 w-full">
                {state === 'sending' ? 'Sending…' : 'Send message'} <Arrow />
              </Button>
            </form>
          )}
        </div>

        {s.socials.length ? (
          <ul className="reveal-stagger min-w-0 self-end border-b border-border">
            {s.socials.map((l) => (
              <li key={l.href} className="border-t border-border">
                <a
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer me"
                  className="group flex min-h-14 items-center justify-between gap-4 no-underline"
                >
                  <span className="font-medium transition-transform duration-(--duration-base) ease-(--ease-out) group-hover:translate-x-1">{l.label}</span>
                  <ArrowUpRight
                    className="size-4 text-muted-foreground transition-transform duration-(--duration-base) ease-(--ease-out) group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                    aria-hidden
                  />
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Container>
  )
}
