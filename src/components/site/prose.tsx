import { useQuery } from '@tanstack/react-query'
import { Fragment, useEffect, useMemo, useRef, useState, type ComponentProps, type MouseEvent, type ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { WIDGET_RE, parseWidgetTag } from '#/lib/blocks'
import { githubStatsQuery, postsQuery, projectsQuery, settingsQuery } from '#/lib/queries'
import { submitForm } from '#/server/fns/forms'
import { useTurnstile } from './turnstile'
import { Button } from '#/components/ui/button'
import { fieldClass } from '#/components/ui/input'
import { cn } from '#/lib/utils'
import { GithubStatsBlock } from './github-stats'
import { SpotifyBlock } from './now-playing'
import { PostRow } from './post-row'
import { ProjectCard } from './project-card'

type Attrs = Record<string, unknown>
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback)
const count = (v: unknown, fallback: number) => Math.min(12, Math.max(1, Number.parseInt(str(v), 10) || fallback))

function GithubWidget() {
  const { data } = useQuery(githubStatsQuery())
  return data ? <GithubStatsBlock data={data} /> : null
}

function ProjectsWidget({ attrs }: { attrs: Attrs }) {
  const { data } = useQuery(projectsQuery())
  const shown = (data ?? []).slice(0, count(attrs.count, 3))
  if (!shown.length) return null
  return (
    <div className="reveal-stagger grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      {shown.map((p, i) => (
        <ProjectCard key={p.id} project={p} index={i} />
      ))}
    </div>
  )
}

function PostsWidget({ attrs }: { attrs: Attrs }) {
  const { data: settings } = useQuery(settingsQuery())
  const tag = str(attrs.tag) || undefined
  const { data } = useQuery({ ...postsQuery({ tag }), enabled: !!settings?.blogEnabled })
  if (!settings?.blogEnabled || !data?.length) return null
  return (
    <ul className="reveal-stagger border-b border-border">
      {data.slice(0, count(attrs.count, 4)).map((post) => (
        <PostRow key={post.id} post={post} />
      ))}
    </ul>
  )
}

const KINDS = {
  contact: { name: true, email: true, message: true, messageLabel: 'Message', title: 'Send a message', button: 'Send', success: 'Thanks. I will get back to you soon.' },
  waitlist: { name: false, email: true, message: false, messageLabel: '', title: 'Join the waitlist', button: 'Join', success: 'You are on the list.' },
  feedback: { name: false, email: true, message: true, messageLabel: 'What is on your mind?', title: 'Share feedback', button: 'Send', success: 'Thanks for the feedback.' },
} as const

function FormWidget({ attrs, page }: { attrs: Attrs; page?: string }) {
  const kind = (str(attrs.kind) in KINDS ? str(attrs.kind) : 'contact') as keyof typeof KINDS
  const k = KINDS[kind]
  const form = str(attrs.id, 'contact').toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 40) || 'contact'
  const ts = useTurnstile()
  const [shownAt] = useState(() => Date.now())
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState('')

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setState('sending')
    setError('')
    try {
      const turnstile = ts.enabled ? await ts.getToken() : undefined
      if (ts.enabled && !turnstile) throw new Error('Could not verify you are human. Reload the page and try again.')
      await submitForm({
        data: {
          form,
          page,
          name: str(f.get('name')) || undefined,
          email: str(f.get('email')) || undefined,
          message: str(f.get('message')) || undefined,
          website: str(f.get('website')) || undefined,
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

  const label = 'mb-1.5 block text-[13px] font-semibold'
  return (
    <div className="rounded-3xl border border-border bg-card p-6 md:p-7">
      {state === 'done' ? (
        <div className="rise py-6 text-center" role="status">
          <p className="font-display text-2xl font-bold tracking-[-0.02em]">{str(attrs.success, k.success)}</p>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="grid gap-4">
          <p className="font-display text-xl font-bold tracking-[-0.01em]">{str(attrs.title, k.title)}</p>
          {k.name ? (
            <div>
              <label htmlFor={`${form}-name`} className={label}>Name</label>
              <input id={`${form}-name`} name="name" required autoComplete="name" maxLength={100} className={cn(fieldClass, 'h-10')} />
            </div>
          ) : null}
          <div>
            <label htmlFor={`${form}-email`} className={label}>Email{kind === 'feedback' ? ' (optional)' : ''}</label>
            <input id={`${form}-email`} name="email" type="email" required={kind !== 'feedback'} autoComplete="email" maxLength={200} className={cn(fieldClass, 'h-10')} />
          </div>
          {k.message ? (
            <div>
              <label htmlFor={`${form}-message`} className={label}>{k.messageLabel}</label>
              <textarea id={`${form}-message`} name="message" required rows={5} maxLength={5000} className={cn(fieldClass, 'resize-y py-2.5 leading-6')} />
            </div>
          ) : null}
          {/* Honeypot: people never see or fill this. */}
          <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label>
              Website
              <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive-text">
              {error}
            </p>
          ) : null}
          <div ref={ts.box} />
          <Button type="submit" variant="primary" size="lg" disabled={state === 'sending'} className="w-full sm:w-auto sm:justify-self-start">
            {state === 'sending' ? 'Sending…' : str(attrs.button, k.button)}
            <ArrowRight />
          </Button>
        </form>
      )}
    </div>
  )
}

export function Widget({ name, attrs, page }: { name: string; attrs: Attrs; page?: string }): ReactNode {
  switch (name) {
    case 'github':
      return <GithubWidget />
    case 'spotify':
      return <SpotifyBlock />
    case 'projects':
      return <ProjectsWidget attrs={attrs} />
    case 'posts':
      return <PostsWidget attrs={attrs} />
    case 'form':
      return <FormWidget attrs={attrs} page={page} />
    default:
      return null
  }
}

/**
 * Server-rendered markdown HTML. Live blocks arrive as empty placeholders and become React components here,
 * so GitHub stats, forms and the rest stay fresh without re-saving the page.
 */
export function Prose({
  html,
  page,
  className,
  ...props
}: { html: string; page?: string } & Omit<ComponentProps<'div'>, 'children' | 'dangerouslySetInnerHTML'>) {
  const timers = useRef(new Map<Element, number>())
  useEffect(() => {
    const pending = timers.current
    return () => {
      pending.forEach((t) => window.clearTimeout(t))
      pending.clear()
    }
  }, [])

  // One delegated handler for the copy buttons on code blocks, wherever they sit (tabs included).
  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    props.onClick?.(event)
    const button = (event.target as Element | null)?.closest?.('[data-copy]') as HTMLButtonElement | null
    const text = button?.closest('figure.code-block')?.querySelector('pre')?.textContent
    if (!button || text == null) return
    const copy = async () => {
      if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text)
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.cssText = 'position:fixed;opacity:0'
      document.body.appendChild(area)
      area.select()
      const ok = document.execCommand('copy')
      area.remove()
      if (!ok) throw new Error('copy failed')
    }
    void copy()
      .then(() => {
        button.setAttribute('data-copied', 'true')
        button.textContent = 'Copied'
        window.clearTimeout(timers.current.get(button))
        timers.current.set(
          button,
          window.setTimeout(() => {
            if (button.isConnected) {
              button.removeAttribute('data-copied')
              button.textContent = 'Copy'
            }
            timers.current.delete(button)
          }, 1500),
        )
      })
      .catch(() => {})
  }

  const parts = useMemo(() => {
    const out: ({ html: string } | { widget: string; attrs: Attrs })[] = []
    let last = 0
    for (const m of html.matchAll(WIDGET_RE)) {
      if (m.index > last) out.push({ html: html.slice(last, m.index) })
      const w = parseWidgetTag(m[1] ?? '')
      out.push({ widget: w.name, attrs: w.attrs })
      last = m.index + m[0].length
    }
    if (last < html.length) out.push({ html: html.slice(last) })
    return out
  }, [html])

  // No widgets: keep the plain single element, so nothing changes for ordinary pages.
  if (parts.length <= 1 && !('widget' in (parts[0] ?? {}))) {
    return <div className={className} {...props} onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />
  }
  return (
    <div className={className} {...props} onClick={onClick}>
      {parts.map((part, i) =>
        'widget' in part ? (
          <div key={i} className="not-prose my-12">
            <Widget name={part.widget} attrs={part.attrs} page={page} />
          </div>
        ) : (
          <Fragment key={i}>
            <div className="contents" dangerouslySetInnerHTML={{ __html: part.html }} />
          </Fragment>
        ),
      )}
    </div>
  )
}
