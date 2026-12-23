import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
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
        if (control.signal.aborted) return true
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
        if (control.signal.aborted) return true
        // A question without an answer would confuse the next request.
        if (!answer) setMessages(messages)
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

  const clear = useCallback(() => {
    running.current?.abort()
    running.current = null
    setMessages([])
    setPending(false)
    setError(null)
  }, [])

  return { messages, pending, error, send, clear, box }
}

/** Starting points that fit the page. */
export function suggestions(path: string): string[] {
  if (/^\/projects\/./.test(path)) return ['What problem does this solve?', 'How is it built?', 'What else is like this?']
  if (/^\/blog\/./.test(path)) return ['What’s the short version?', 'What should I take away from this?', 'Any related work?']
  if (path === '/projects') return ['Which project should I look at first?', 'What’s built with Go?', 'What does Raditya do at work?']
  return ['What does Raditya work on?', 'Which project should I look at first?', 'What’s he listening to lately?']
}

export function AskThread({ ask, path, onSend: send, onLeave }: { ask: ReturnType<typeof useAsk>; path: string; onSend: (question: string) => void; onLeave: () => void }) {
  const { messages, pending, error } = ask
  const { data: projects = [] } = useQuery(projectsQuery())
  const links = projects.map((p) => ({ name: p.name, href: `/projects/${p.slug}` })).filter((l) => l.href !== path)
  const last = useRef<HTMLParagraphElement>(null)
  const asked = messages.filter((m) => m.role === 'user').length
  // Each new question moves to the top, and its answer fills in underneath without the text jumping.
  useEffect(() => {
    if (asked > 1) last.current?.scrollIntoView({ block: 'start' })
  }, [asked])

  if (!messages.length)
    return (
      <div className="p-3 sm:p-4">
        {error ? <p role="alert" className="mb-4 text-[15px]">{error}</p> : null}
        <ul className="flex flex-col items-start gap-1">
          {suggestions(path).map((q) => (
            <li key={q}>
              <button
                type="button"
                onClick={() => send(q)}
                className="min-h-10 cursor-pointer rounded-sm px-1 text-left text-[15px] text-muted-foreground transition-colors hover:text-foreground"
              >
                {q}
              </button>
            </li>
          ))}
        </ul>
      </div>
    )

  const waiting = pending && messages.at(-1)?.role === 'user'
  return (
    <div className="space-y-4 p-4 sm:p-5" aria-live="polite" aria-busy={pending}>
      {messages.map((m, i) =>
        m.role === 'user' ? (
          <p key={i} ref={i >= messages.length - 2 ? last : undefined} className="scroll-mt-4 font-medium [overflow-wrap:anywhere] not-first:border-t not-first:border-border not-first:pt-4">
            {m.content}
          </p>
        ) : (
          <Answer key={i} text={linkNames(m.content, links)} onLeave={onLeave} />
        ),
      )}
      {waiting ? (
        <p>
          <span className="sr-only">Reading the site…</span>
          <span aria-hidden className="inline-block h-[1.1em] w-[2px] bg-brand-text align-middle motion-safe:animate-blink" />
        </p>
      ) : null}
      {error ? <p role="alert" className="text-sm text-muted-foreground">{error}</p> : null}
    </div>
  )
}

const TOKEN = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g

/** Code, bold and links. The text comes from a model, so only site paths, https and mail addresses become links. */
function inline(text: string, onLeave: () => void): ReactNode[] {
  // A link still being written shows as its label, not as half a URL.
  const shown = text.replace(/\[([^\]]*)(\](\([^)]*)?)?$/, '$1')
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
