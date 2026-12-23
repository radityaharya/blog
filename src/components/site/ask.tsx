import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { askEnabledQuery, projectsQuery, turnstileQuery } from '#/lib/queries'
import type { AskMessage } from '#/lib/types'
import { cn } from '#/lib/utils'
import { openCommandPalette } from './command-palette-trigger'
import { SmartLink } from './smart-link'
import { useTurnstile } from './turnstile'

/** One quiet line on a page. Opens the ⌘K panel ready for a question. Renders nothing while Ask is off. */
export function AskLine({ children, className }: { children: string; className?: string }) {
  const { data: on } = useQuery(askEnabledQuery())
  if (!on) return null
  return (
    <button
      type="button"
      onClick={() => openCommandPalette({ ask: true })}
      className={cn(
        'group flex min-h-14 w-full cursor-pointer items-center gap-4 border-y border-border text-left text-[15px] text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground',
        className,
      )}
    >
      <span className="flex min-w-0 flex-1 items-center">
        <span className="truncate">{children}</span>
        <span aria-hidden className="ml-1 h-[1.1em] w-[2px] shrink-0 bg-brand-text motion-safe:animate-blink" />
      </span>
      <span aria-hidden className="font-mono text-xs">
        ask
      </span>
    </button>
  )
}

/** The conversation. It lives as long as the page is open and is never stored. */
export function useAsk() {
  const [messages, setMessages] = useState<AskMessage[]>([])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const running = useRef<AbortController | null>(null)
  const queryClient = useQueryClient()
  const { box, getToken, reset } = useTurnstile('ask')
  const human = useRef({ getToken, reset })
  human.current = { getToken, reset }
  useEffect(() => () => running.current?.abort(), [])

  /** False when it got no answer, so the question can go back in the box. */
  const send = useCallback(
    async (question: string): Promise<boolean> => {
      const content = question.trim()
      if (!content || running.current) return false
      const control = new AbortController()
      running.current = control
      const asked: AskMessage[] = [...messages, { role: 'user', content }]
      setMessages(asked)
      setPending(true)
      setError(null)
      let answer = ''
      let turnstile: string | null | undefined
      try {
        turnstile = (await queryClient.ensureQueryData(turnstileQuery())) ? await human.current.getToken() : undefined
        control.signal.throwIfAborted()
        if (turnstile === null) throw new Error('Could not verify you are human. Try again in a moment.')
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: asked, path: window.location.pathname, turnstile }),
          signal: control.signal,
        })
        if (!res.ok || !res.body) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null
          throw new Error(body?.error)
        }
        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          answer += decoder.decode(value, { stream: true })
          setMessages([...asked, { role: 'assistant', content: answer }])
        }
      } catch (err) {
        // Cleared or closed, as opposed to stopped.
        if (running.current !== control) return true
        // A question without an answer would confuse the next request.
        if (!answer) setMessages(messages)
        if (control.signal.aborted) return !!answer
        const known = err instanceof Error && !(err instanceof TypeError) && err.message
        setError(answer ? 'The answer was cut off.' : known || 'I can’t answer right now. Try again in a bit.')
        return !!answer
      } finally {
        // Only once used: resetting an unfinished check would throw away what the visitor is solving.
        if (turnstile) human.current.reset()
        if (running.current === control) {
          running.current = null
          setPending(false)
        }
      }
      return true
    },
    [messages, queryClient],
  )

  const stop = useCallback(() => running.current?.abort(), [])

  const clear = useCallback(() => {
    running.current?.abort()
    running.current = null
    setMessages([])
    setPending(false)
    setError(null)
  }, [])

  return { messages, pending, error, send, stop, clear, box }
}

/** Starting points that fit the page. */
export function suggestions(path: string): string[] {
  if (/^\/projects\/./.test(path)) return ['What problem does this solve?', 'How is it built?', 'What else is like this?']
  if (/^\/blog\/./.test(path)) return ['What’s the short version?', 'What should I take away from this?', 'Any related work?']
  if (path === '/projects') return ['Which project should I look at first?', 'What’s built with Go?', 'What does Raditya do at work?']
  return ['What does Raditya work on?', 'Which project should I look at first?', 'What’s he listening to lately?']
}

/** Keeps the panel above the on-screen keyboard, which phones draw over the page without resizing it. */
export function useVisibleArea(on: boolean) {
  useEffect(() => {
    const view = window.visualViewport
    if (!on || !view) return
    const root = document.documentElement.style
    const measure = () => {
      root.setProperty('--ask-top', `${view.offsetTop}px`)
      root.setProperty('--ask-height', `${view.height}px`)
    }
    measure()
    view.addEventListener('resize', measure)
    view.addEventListener('scroll', measure)
    return () => {
      view.removeEventListener('resize', measure)
      view.removeEventListener('scroll', measure)
    }
  }, [on])
}

export function AskThread({ ask, path, onSend: send, onLeave }: { ask: ReturnType<typeof useAsk>; path: string; onSend: (question: string) => void; onLeave: () => void }) {
  const { messages, pending, error } = ask
  const { data: projects = [] } = useQuery(projectsQuery())
  const links = projects.map((p) => ({ name: p.name, href: `/projects/${p.slug}` })).filter((l) => l.href !== path)
  const scroller = useRef<HTMLDivElement>(null)

  // Newest first, right under the input. Older ones move down.
  const turns: { question: string; answer?: string }[] = []
  for (const m of messages) {
    if (m.role === 'user') turns.push({ question: m.content })
    else if (turns.length) turns.at(-1)!.answer = m.content
  }
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0
  }, [turns.length])

  return (
    // `relative` keeps the hidden label below inside this box. Without it the whole panel becomes scrollable.
    <div
      ref={scroller}
      className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin] sm:px-5"
    >
      {error ? <p role="alert" className="mb-4 text-sm text-muted-foreground">{error}</p> : null}
      {turns.length ? (
        <div aria-live="polite" aria-busy={pending}>
          {turns
            .map((t, i) => (
              <section key={i} className="border-border not-first:mt-6 not-first:border-t not-first:pt-5">
                <p className="mb-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">{t.question}</p>
                {t.answer ? (
                  <Answer text={linkNames(t.answer, links)} onLeave={onLeave} />
                ) : pending && i === turns.length - 1 ? (
                  <p className="text-[15px] leading-[1.65]">
                    <span className="sr-only">Reading the site…</span>
                    <span aria-hidden className="inline-block h-[1.1em] w-[2px] bg-brand-text align-middle motion-safe:animate-blink" />
                  </p>
                ) : null}
              </section>
            ))
            .reverse()}
        </div>
      ) : (
        <ul className="-my-1">
          {suggestions(path).map((q) => (
            <li key={q}>
              <button
                type="button"
                onClick={() => send(q)}
                className="min-h-11 w-full cursor-pointer text-left text-[15px] text-muted-foreground transition-colors hover:text-foreground"
              >
                {q}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const TOKEN = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g

/** Code, bold and links. The text comes from a model, so only site paths, https and mail addresses become links. */
function inline(text: string, onLeave: () => void): ReactNode[] {
  // A link still being written shows as its label, not as half a URL.
  const shown = text
    .replace(/\[([^\]]*)(\](\([^)]*)?)?$/, '$1')
    // Links are already set in a heavier weight, so bold around or inside one is dropped.
    .replace(/\*\*(\[[^\]]+\]\([^)\s]+\))\*\*/g, '$1')
    .replace(/\[\*\*([^\]*]+)\*\*\]\(/g, '[$1](')
  const out: ReactNode[] = []
  let at = 0
  for (const m of shown.matchAll(TOKEN)) {
    out.push(shown.slice(at, m.index))
    at = m.index + m[0].length
    const [, code, bold, label, raw = ''] = m
    const href = raw.replace(/^https:\/\/radityaharya\.com(?=\/|$)/, '') || '/'
    if (code) out.push(<code key={m.index} className="rounded-[4px] bg-muted px-1 py-0.5 font-mono text-[0.86em]">{code}</code>)
    else if (bold) out.push(<strong key={m.index}>{bold}</strong>)
    else if (/^(\/(?!\/)|https:\/\/|mailto:)/.test(href))
      out.push(
        <SmartLink key={m.index} href={href} onClick={href.startsWith('/') ? onLeave : undefined} className="font-medium text-brand-text underline underline-offset-4">
          {label}
        </SmartLink>,
      )
    else out.push(label)
  }
  out.push(shown.slice(at))
  return out
}

/** Links the first mention of each project, since models often forget to. Code and existing links stay as they are. */
function linkNames(text: string, links: { name: string; href: string }[]) {
  for (const { name, href } of links) {
    if (text.includes(`](${href})`)) continue
    const safe = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const path = href.replace(/\//g, '\\/')
    let done = false
    text = text.replace(new RegExp(`\`[^\`]*\`|\\[[^\\]]*(?:\\]\\([^)]*\\)|$)|(\\*\\*)?(?<![\\w/-])${safe}(?![\\w/-])\\1(?: \\(${path}\\))?`, 'g'), (found) => {
      if (done || /^[`[]/.test(found)) return found
      done = true
      return `[${name}](${href})`
    })
  }
  return text
}

function Answer({ text, onLeave }: { text: string; onLeave: () => void }) {
  const blocks: { list: boolean; lines: string[] }[] = []
  for (const line of text.split('\n')) {
    const item = /^\s*(?:[-*•]|\d+\.)\s+(.*)/.exec(line)
    const prev = blocks.at(-1)
    if (!line.trim()) blocks.push({ list: false, lines: [] })
    else if (item) prev?.list ? prev.lines.push(item[1]!) : blocks.push({ list: true, lines: [item[1]!] })
    else if (prev && !prev.list && prev.lines.length) prev.lines.push(line)
    else blocks.push({ list: false, lines: [line.replace(/^#+\s+/, '')] })
  }
  return (
    <div className="space-y-3 text-[15px] leading-[1.65] [overflow-wrap:anywhere]">
      {blocks
        .filter((b) => b.lines.length)
        .map((b, i) =>
          b.list ? (
            <ul key={i} className="list-disc space-y-1 pl-5 marker:text-muted-foreground">
              {b.lines.map((l, j) => (
                <li key={j}>{inline(l, onLeave)}</li>
              ))}
            </ul>
          ) : (
            <p key={i}>{inline(b.lines.join(' '), onLeave)}</p>
          ),
        )}
    </div>
  )
}
