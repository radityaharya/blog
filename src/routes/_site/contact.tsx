import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { settingsQuery } from '#/lib/queries'
import { Chip, Container } from '#/components/site/layout'
import { Button } from '#/components/ui/button'
import { fieldClass } from '#/components/ui/input'
import { cn } from '#/lib/utils'
import { seo, pageJsonLd } from '#/lib/seo'

export const Route = createFileRoute('/_site/contact')({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(settingsQuery()),
  head: () =>
    seo({
      title: 'Contact',
      description: 'Get in touch through email or social media.',
      path: '/contact',
      jsonLd: [pageJsonLd({ title: 'Contact', description: 'Get in touch through email or social media.', path: '/contact' })],
    }),
  component: ContactPage,
})

const TOPICS = ['A project', 'A question', 'Collaboration', 'Something else']

function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-semibold">
      {children}
    </label>
  )
}

function ContactPage() {
  const { data: s } = useSuspenseQuery(settingsQuery())
  const [topic, setTopic] = useState(TOPICS[0]!)

  // No mail backend: the form composes a message in the visitor's mail client.
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const body = `${f.get('message') ?? ''}\n\n${f.get('name') ?? ''}\n${f.get('email') ?? ''}`
    window.location.href = `mailto:${s.email}?subject=${encodeURIComponent(topic)}&body=${encodeURIComponent(body)}`
  }

  const rows = [
    { label: 'Email', value: s.email, href: `mailto:${s.email}` },
    ...s.socials.map((l) => ({
      label: l.label,
      value: l.href.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''),
      href: l.href,
    })),
  ]

  return (
    <Container className="pt-10 md:pt-16">
      <div className="grid items-start gap-12 lg:grid-cols-[1fr_560px] lg:gap-16">
        <div className="seq">
          <span className="inline-flex h-[22px] items-center rounded-xs bg-brand px-2 text-[11.5px] font-semibold text-brand-foreground">
            Contact
          </span>
          <h1 className="mt-6 mb-5 font-display text-[clamp(3rem,1.5rem+6vw,5rem)] leading-none font-bold tracking-[-0.035em]">
            Let&rsquo;s talk.
          </h1>
          <p className="max-w-[460px] text-[19px] leading-[30px] text-muted-foreground">
            Got a project, a question, or a messy problem? Send a note and I&rsquo;ll get back to you.
          </p>
          <ul className="mt-10 max-w-[460px]">
            {rows.map((r, i) => (
              <li key={r.href} className="rise border-t border-border last:border-b" style={{ '--d': `${320 + i * 70}ms` } as React.CSSProperties}>
                <a
                  href={r.href}
                  target={r.href.startsWith('mailto:') ? undefined : '_blank'}
                  rel="noopener noreferrer"
                  className="group grid grid-cols-[90px_1fr_auto] items-center gap-4 py-4 no-underline transition-[padding] duration-[var(--duration-base)] ease-[var(--ease-out-quick)] hover:pl-2"
                >
                  <span className="text-sm text-muted-foreground">{r.label}</span>
                  <span className="truncate text-[15px] font-medium">{r.value}</span>
                  <ArrowRight className="size-4 text-muted-foreground transition-transform duration-[var(--duration-fast)] group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </div>

        <form onSubmit={onSubmit} className="rise rounded-3xl border border-border bg-card p-6 [--d:200ms] md:p-7">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="c-name">Name</Label>
              <input id="c-name" name="name" required autoComplete="name" className={cn(fieldClass, 'h-10')} />
            </div>
            <div>
              <Label htmlFor="c-email">Email</Label>
              <input id="c-email" name="email" type="email" required autoComplete="email" className={cn(fieldClass, 'h-10')} />
            </div>
          </div>
          <fieldset className="mt-5">
            <legend className="mb-2 text-[13px] font-semibold">What is it about?</legend>
            <div className="flex flex-wrap gap-2">
              {TOPICS.map((t) => (
                <Chip key={t} active={topic === t} onClick={() => setTopic(t)}>
                  {t}
                </Chip>
              ))}
            </div>
          </fieldset>
          <div className="mt-5">
            <Label htmlFor="c-message">Message</Label>
            <textarea id="c-message" name="message" required rows={6} className={cn(fieldClass, 'resize-y py-2.5 leading-6')} />
            <p className="mt-1.5 text-[13px] text-muted-foreground">This opens your mail app with the message filled in.</p>
          </div>
          <Button type="submit" variant="primary" size="lg" className="mt-6 w-full">
            Send message <ArrowRight />
          </Button>
        </form>
      </div>
    </Container>
  )
}
