import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useRouter } from '@tanstack/react-router'
import {
  ArrowDown,
  ArrowLeft,
  Square,
  X,
  ArrowUp,
  BookOpen,
  CornerDownLeft,
  FileText,
  FolderGit2,
  Home,
  Loader2,
  Mail,
  MessageCircle,
  Rss,
  Search,
  SunMoon,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { askEnabledQuery, navPagesQuery, postsQuery, projectsQuery, settingsQuery } from '#/lib/queries'
import type { Project } from '#/lib/types'
import { cn } from '#/lib/utils'
import { Dialog, DialogContent } from '#/components/ui/dialog'
import { AskThread, useAsk, useVisibleArea } from './ask'
import { repoHref } from './project-card'

const GROUP_ORDER = ['Ask', 'Pages', 'Posts', 'Projects', 'Actions'] as const
type Group = (typeof GROUP_ORDER)[number]

const EMPTY_LIMIT: Record<Group, number> = { Ask: 1, Pages: 12, Posts: 5, Projects: 4, Actions: 5 }
const QUERY_LIMIT = 8
/** Stable empty array so memoized items don't churn while queries load. */
const EMPTY_LIST: never[] = []

interface PaletteItem {
  id: string
  group: Group
  label: string
  /** Right-aligned mono hint, e.g. a path or hostname. */
  hint?: string
  /** Extra searchable text that isn't displayed. */
  keywords?: string
  icon: LucideIcon
  run: () => void
  preload?: () => unknown
}

interface ScoredItem {
  item: PaletteItem
  score: number
}

interface ResultGroup {
  group: Group
  items: PaletteItem[]
  total: number
  start: number
}

function hostOf(href: string) {
  try {
    return new URL(href).hostname.replace(/^www\./, '')
  } catch {
    return href
  }
}

function toggleTheme() {
  const root = document.documentElement
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark'
  try {
    localStorage.setItem('theme', next)
  } catch {
    /* ignore storage failures */
  }
  const apply = () => {
    root.dataset.theme = next
    root.dataset.themeMode = next
  }
  if (typeof document.startViewTransition === 'function') document.startViewTransition(apply)
  else apply()
}

// ───────────────────────── fuzzy matching ─────────────────────────

/** Subsequence match with bonuses for consecutive chars and word starts. */
function matchToken(token: string, text: string): number | null {
  if (!token) return 0
  let score = 0
  let from = 0
  let prev = -2
  for (const char of token) {
    const index = text.indexOf(char, from)
    if (index === -1) return null
    // Scattered letters across a long title are noise, not a match.
    if (prev >= 0) score -= Math.max(0, index - prev - 1) * 2
    if (index === prev + 1) score += 7
    if (index === 0 || /[\s\-_/.,:()]/.test(text[index - 1] ?? '')) score += 9
    score += Math.max(0, 3 - index * 0.05)
    prev = index
    from = index + 1
  }
  // Slightly prefer tighter matches.
  const total = score - text.length * 0.04
  return total > 0 ? total : null
}

function scoreItem(tokens: string[], item: PaletteItem): number | null {
  if (!tokens.length) return 0
  const label = item.label.toLowerCase()
  const keywords = (item.keywords ?? '').toLowerCase()
  let total = 0
  for (const token of tokens) {
    // Prefer hits in the visible label, then fall back to hidden keywords.
    const inLabel = matchToken(token, label)
    if (inLabel !== null) {
      total += inLabel + 12
      continue
    }
    const inKeywords = matchToken(token, keywords)
    if (inKeywords === null || inKeywords < 4) return null
    total += inKeywords
  }
  return total
}

interface HighlightRun {
  text: string
  match: boolean
}

/** Split a label into matched / unmatched runs for the current query tokens. */
function highlightRuns(label: string, query: string): HighlightRun[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!tokens.length) return [{ text: label, match: false }]
  const marks = new Array<boolean>(label.length).fill(false)
  const lower = label.toLowerCase()

  for (const token of tokens) {
    let from = 0
    const positions: number[] = []
    let matched = true
    for (const char of token) {
      const index = lower.indexOf(char, from)
      if (index === -1) {
        matched = false
        break
      }
      positions.push(index)
      from = index + 1
    }
    if (matched) for (const index of positions) marks[index] = true
  }

  const runs: HighlightRun[] = []
  for (let i = 0; i < label.length; i++) {
    const last = runs[runs.length - 1]
    if (last && last.match === marks[i]) last.text += label[i]
    else runs.push({ text: label[i]!, match: marks[i]! })
  }
  return runs
}

function HighlightedLabel({ label, query }: { label: string; query: string }) {
  const runs = highlightRuns(label, query)
  return (
    <>
      {runs.map((run, index) =>
        run.match ? (
          <mark key={index} className="rounded-[3px] bg-brand px-0 text-brand-foreground">
            {run.text}
          </mark>
        ) : (
          <span key={index}>{run.text}</span>
        ),
      )}
    </>
  )
}

// ───────────────────────── palette ─────────────────────────

/**
 * Site-wide ⌘K / Ctrl+K command palette: fuzzy search over pages, posts,
 * projects and actions, with arrow/enter keyboard nav, hover selection,
 * highlighted matches, kbd hints and route prefetch on highlight.
 */
export default function CommandPalette({
  open,
  startAsking = false,
  onOpenChange: setOpen,
}: {
  open: boolean
  startAsking?: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [asking, setAsking] = useState(startAsking)
  const ask = useAsk()
  const { data: canAsk = false } = useQuery(askEnabledQuery())
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const { send } = ask
  useVisibleArea(open && asking)
  const submit = useCallback(
    async (question: string) => {
      setQuery('')
      if (!(await send(question))) setQuery((typed) => typed || question)
    },
    [send],
  )
  const navigate = useNavigate()
  const router = useRouter()

  const { data: settings } = useQuery(settingsQuery())
  const navPagesResult = useQuery(navPagesQuery())
  const blogEnabled = settings?.blogEnabled ?? false
  const postsResult = useQuery({ ...postsQuery(), enabled: open && blogEnabled })
  const projectsResult = useQuery({ ...projectsQuery(), enabled: open })
  const navPages = navPagesResult.data ?? EMPTY_LIST
  const posts = blogEnabled ? (postsResult.data ?? EMPTY_LIST) : EMPTY_LIST
  const projects = projectsResult.data ?? EMPTY_LIST
  const loading =
    open && ((blogEnabled && postsResult.isFetching && !postsResult.data) || (projectsResult.isFetching && !projectsResult.data))

  // Reset the query/selection whenever the palette opens, and focus the input.
  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    setAsking(startAsking)
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })
    return () => cancelAnimationFrame(frame)
  }, [open, startAsking])

  const allItems = useMemo<PaletteItem[]>(() => {
    const githubBase =
      settings?.socials
        .find((social) => /github\.com/i.test(social.href))
        ?.href.replace(/\/+$/, '') ?? 'https://github.com/radityaharya'
    const email = settings?.email ?? 'contact@radityaharya.com'

    const pages: PaletteItem[] = [
      {
        id: 'page-home',
        group: 'Pages',
        label: 'Home',
        hint: '/',
        keywords: 'start landing homepage index',
        icon: Home,
        run: () => navigate({ to: '/' }),
        preload: () => router.preloadRoute({ to: '/' }),
      },
      ...(blogEnabled
        ? [
            {
              id: 'page-writing',
              group: 'Pages' as const,
              label: 'Writing',
              hint: '/blog',
              keywords: 'blog posts articles archive',
              icon: BookOpen,
              run: () => navigate({ to: '/blog' }),
              preload: () => router.preloadRoute({ to: '/blog' }),
            },
          ]
        : []),
      {
        id: 'page-projects',
        group: 'Pages',
        label: 'Work',
        hint: '/projects',
        keywords: 'work side projects portfolio github',
        icon: FolderGit2,
        run: () => navigate({ to: '/projects' }),
        preload: () => router.preloadRoute({ to: '/projects' }),
      },
      {
        id: 'page-about',
        group: 'Pages',
        label: 'About',
        hint: '/about',
        keywords: 'bio me experience tools',
        icon: UserRound,
        run: () => navigate({ to: '/about' }),
        preload: () => router.preloadRoute({ to: '/about' }),
      },
      {
        id: 'page-contact',
        group: 'Pages',
        label: 'Contact',
        hint: '/contact',
        keywords: 'email hire message get in touch',
        icon: Mail,
        run: () => navigate({ to: '/contact' }),
        preload: () => router.preloadRoute({ to: '/contact' }),
      },
      ...navPages
        .filter((page) => page.slug !== 'about' && page.slug !== 'contact')
        .map<PaletteItem>((page) => ({
          id: `page-${page.slug}`,
          group: 'Pages',
          label: page.title,
          hint: `/${page.slug}`,
          keywords: page.slug,
          icon: FileText,
          run: () => navigate({ to: '/$slug', params: { slug: page.slug } }),
          preload: () => router.preloadRoute({ to: '/$slug', params: { slug: page.slug } }),
        })),
    ]

    const postItems = posts.map<PaletteItem>((post) => ({
      id: `post-${post.id}`,
      group: 'Posts',
      label: post.title,
      hint: `/blog/${post.slug}`,
      keywords: `${post.slug} ${(post.excerpt ?? '').slice(0, 240)} ${post.tags.map((tag) => tag.name).join(' ')}`,
      icon: FileText,
      run: () => navigate({ to: '/blog/$slug', params: { slug: post.slug } }),
      preload: () => router.preloadRoute({ to: '/blog/$slug', params: { slug: post.slug } }),
    }))

    const projectItems = projects.map<PaletteItem>((project: Project) => {
      const live = project.url?.trim() || null
      const source = repoHref(project.repo, githubBase)
      const href = live ?? source
      return {
        id: `project-${project.id}`,
        group: 'Projects',
        label: project.name,
        hint: live ? hostOf(live) : source ? 'GitHub' : '/projects',
        keywords: `${project.repo ?? ''} ${project.language ?? ''} ${project.description ?? ''} ${(project.topics ?? []).join(' ')}`,
        icon: FolderGit2,
        run: () => {
          if (href) window.open(href, '_blank', 'noopener,noreferrer')
          else navigate({ to: '/projects' })
        },
      }
    })

    const actions: PaletteItem[] = [
      {
        id: 'action-theme',
        group: 'Actions',
        label: 'Toggle theme',
        hint: 'light / dark',
        keywords: 'appearance dark mode color scheme',
        icon: SunMoon,
        run: toggleTheme,
      },
      ...(blogEnabled
        ? [
            {
              id: 'action-rss',
              group: 'Actions' as const,
              label: 'RSS feed',
              hint: '/rss.xml',
              keywords: 'subscribe xml atom feed',
              icon: Rss,
              run: () => window.open('/rss.xml', '_blank', 'noopener,noreferrer'),
            },
          ]
        : []),
      {
        id: 'action-email',
        group: 'Actions',
        label: 'Email me',
        hint: email,
        keywords: 'contact mail message hello',
        icon: Mail,
        run: () => {
          window.location.href = `mailto:${email}`
        },
      },
    ]

    return [...pages, ...postItems, ...projectItems, ...actions]
  }, [settings, blogEnabled, navPages, posts, projects, navigate, router])

  const groups = useMemo<ResultGroup[]>(() => {
    const trimmed = query.trim()
    const tokens = trimmed.toLowerCase().split(/\s+/).filter(Boolean)
    const scored: ScoredItem[] = []
    for (const item of allItems) {
      const score = scoreItem(tokens, item)
      if (score !== null) scored.push({ item, score })
    }

    const collected = GROUP_ORDER.flatMap((group) => {
      const matches = scored.filter((entry) => entry.item.group === group)
      const total = matches.length
      if (!total) return []
      if (trimmed) matches.sort((a, b) => b.score - a.score || a.item.label.localeCompare(b.item.label))
      const items = matches.slice(0, trimmed ? QUERY_LIMIT : EMPTY_LIMIT[group]).map((entry) => entry.item)
      return [{ group, items, total, topScore: matches[0]?.score ?? 0 }]
    })

    // Empty query: stable Pages → Posts → Projects → Actions. While searching,
    // the group with the strongest hit floats up so exact actions aren't buried.
    if (trimmed) {
      collected.sort(
        (a, b) => b.topScore - a.topScore || GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group),
      )
    }

    if (canAsk) {
      const item: PaletteItem = {
        id: 'ask',
        group: 'Ask',
        label: trimmed ? `Ask “${trimmed}”` : 'Ask a question',
        hint: trimmed ? undefined : 'about this page',
        icon: MessageCircle,
        run: () => {
          setAsking(true)
          if (trimmed) void submit(trimmed)
          inputRef.current?.focus()
        },
      }
      // A full question goes to Ask on Enter. A word or two is more likely a search.
      const isQuestion = !trimmed || !collected.length || tokens.length > 3 || trimmed.endsWith('?')
      collected[isQuestion ? 'unshift' : 'push']({ group: 'Ask', items: [item], total: 1, topScore: 0 })
    }

    let offset = 0
    return collected.map(({ group, items, total }) => {
      const start = offset
      offset += items.length
      return { group, items, total, start }
    })
  }, [allItems, query, canAsk, submit])

  const flat = useMemo(() => groups.flatMap((group) => group.items), [groups])
  const activeSafe = flat.length ? Math.min(active, flat.length - 1) : 0

  // Prefetch the highlighted destination (debounced so scrubbing arrows is cheap).
  useEffect(() => {
    if (!open) return
    const item = flat[activeSafe]
    if (!item?.preload) return
    const preload = item.preload
    const timer = window.setTimeout(() => {
      try {
        void Promise.resolve(preload()).catch(() => {})
      } catch {
        /* preload is best-effort */
      }
    }, 60)
    return () => window.clearTimeout(timer)
  }, [open, flat, activeSafe])

  // Keep the active option in view while arrowing through results.
  useEffect(() => {
    if (!open) return
    const el = document.getElementById(`cmdk-item-${activeSafe}`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [open, activeSafe, flat])

  function close() {
    setOpen(false)
    setQuery('')
  }

  function runItem(item: PaletteItem) {
    if (item.group !== 'Ask') close()
    item.run()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Enter also confirms a word in Japanese, Chinese and other input methods.
    if (event.nativeEvent.isComposing) return
    if (asking) {
      if (event.key === 'Enter') {
        event.preventDefault()
        if (!query.trim() || ask.pending) return
        void submit(query)
      } else if (event.key === 'Backspace' && !query) {
        event.preventDefault()
        setAsking(false)
      } else if (event.key === 'Escape') {
        event.preventDefault()
        close()
      }
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (flat.length) setActive((activeSafe + 1) % flat.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (flat.length) setActive((activeSafe - 1 + flat.length) % flat.length)
    } else if (event.key === 'Home') {
      event.preventDefault()
      if (flat.length) setActive(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      if (flat.length) setActive(flat.length - 1)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const item = flat[activeSafe]
      if (item) runItem(item)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      close()
    }
  }

  const trimmedQuery = query.trim()

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery('')
      }}
    >
      <DialogContent
        size="lg"
        showClose={false}
        ariaLabel="Command palette"
        className={cn(
          'animate-pop-in',
          'right-0! left-0! mx-auto! translate-x-0! translate-y-0! p-0 sm:max-w-xl',
          asking
            ? 'max-sm:top-(--ask-top,0px)! max-sm:h-(--ask-height,100dvh)! max-sm:max-h-none! max-sm:w-full! max-sm:rounded-none! max-sm:border-0! sm:top-[10dvh]! sm:max-h-[min(36rem,80dvh)]! sm:rounded-2xl!'
            : 'top-[10dvh]! max-h-[min(38rem,78dvh)]! w-[calc(100vw-1.5rem)]! rounded-2xl!',
          // Set once there is an answer, so the panel does not grow line by line while one is written.
          asking && ask.messages.length > 0 && 'sm:h-[min(36rem,80dvh)]!',
        )}
      >
        <BaseDialog.Title className="sr-only">Command palette</BaseDialog.Title>

        {/* One input for both modes, so switching never drops focus or the phone keyboard. */}
        <div className={cn('flex h-14 shrink-0 items-center gap-3 border-border px-4 sm:px-5', 'border-b', asking && 'gap-2 px-2.5 sm:px-3')}>
          {asking ? (
            <button
              type="button"
              aria-label="Back to search"
              title="Back to search"
              onClick={() => {
                setAsking(false)
                inputRef.current?.focus()
              }}
              className={iconButton}
            >
              <ArrowLeft className="size-4" aria-hidden />
            </button>
          ) : (
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
            }}
            onKeyDown={handleKeyDown}
            maxLength={asking ? 500 : undefined}
            enterKeyHint={asking ? 'send' : 'go'}
            placeholder={asking ? (ask.messages.length ? 'Ask a follow-up…' : 'Ask about this page, or anything…') : canAsk ? 'Search, or ask a question…' : blogEnabled ? 'Search pages, posts, projects…' : 'Search pages and projects…'}
            aria-label={asking ? 'Your question' : 'Search the site'}
            {...(asking ? {} : ({ role: 'combobox', 'aria-expanded': true, 'aria-controls': 'cmdk-results', 'aria-autocomplete': 'list' } as const))}
            aria-activedescendant={!asking && flat.length ? `cmdk-item-${activeSafe}` : undefined}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="h-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
          />
          {loading ? (
            <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />
          ) : null}
          {asking ? (
            <>
            <button
              type="button"
              aria-label={ask.pending ? 'Stop' : 'Send'}
              disabled={!ask.pending && !query.trim()}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => (ask.pending ? ask.stop() : void submit(query))}
              className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full bg-brand text-brand-foreground transition-colors disabled:cursor-default disabled:bg-muted disabled:text-muted-foreground"
            >
              {ask.pending ? <Square className="size-3 fill-current" aria-hidden /> : <ArrowUp className="size-4" aria-hidden />}
            </button>
            <button type="button" aria-label="Close" onClick={close} className={cn(iconButton, 'sm:hidden')}>
              <X className="size-4" aria-hidden />
            </button>
            </>
          ) : (
          <kbd className="hidden shrink-0 items-center rounded-xs bg-muted px-1.5 py-0.5 font-mono text-[10px] leading-none font-medium text-muted-foreground sm:inline-flex">
            Esc
          </kbd>
          )}
        </div>

        {asking ? (
          <>
            <div ref={ask.box} className="shrink-0 px-4 sm:px-5" />
            <AskThread ask={ask} path={open ? window.location.pathname : '/'} onSend={(q) => void submit(q)} onLeave={close} />
          </>
        ) : (
        <div
          id="cmdk-results"
          role="listbox"
          aria-label="Results"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2"
        >
          {flat.length === 0 ? (
            <div className="flex flex-col items-center gap-1 px-4 py-10 text-center">
              <p className="text-base font-semibold">
                {loading ? 'Searching…' : `No matches for “${trimmedQuery}”`}
              </p>
              {!loading ? (
                <p className="text-sm text-muted-foreground">Try a page name, a post title, or “theme”.</p>
              ) : null}
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.group} role="group" aria-label={group.group} className="mb-1 last:mb-0">
                <div className="flex items-center gap-2 px-2.5 pt-2 pb-1">
                  <span className="text-xs leading-none font-medium text-muted-foreground">{group.group}</span>
                  <span className="font-mono text-[10px] leading-none text-muted-foreground/70">
                    {group.items.length < group.total
                      ? `${group.items.length} of ${group.total}`
                      : group.total}
                  </span>
                </div>
                <div className="space-y-0.5">
                  {group.items.map((item, index) => {
                    const flatIndex = group.start + index
                    const isActive = flatIndex === activeSafe
                    const Icon = item.icon
                    return (
                      <button
                        key={item.id}
                        id={`cmdk-item-${flatIndex}`}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        tabIndex={-1}
                        onMouseEnter={() => setActive(flatIndex)}
                        onMouseMove={() => {
                          if (activeSafe !== flatIndex) setActive(flatIndex)
                        }}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => runItem(item)}
                        className={cn(
                          'group flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-[10px] px-2.5 py-2 text-left text-[13px] transition-colors',
                          isActive ? 'bg-muted' : 'hover:bg-panel',
                        )}
                      >
                        <span
                          className={cn(
                            'grid size-7 shrink-0 place-items-center rounded-sm transition-colors',
                            isActive ? 'bg-brand text-brand-foreground' : 'bg-muted text-muted-foreground',
                          )}
                        >
                          <Icon className="size-4" aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1 truncate font-medium">
                          <HighlightedLabel label={item.label} query={group.group === 'Ask' ? '' : query} />
                        </span>
                        {item.hint ? (
                          <span className="hidden max-w-44 truncate font-mono text-[11px] leading-none text-muted-foreground sm:inline">
                            {item.hint}
                          </span>
                        ) : null}
                        <kbd
                          className={cn(
                            'hidden shrink-0 items-center rounded-xs bg-card px-1 py-1 font-mono text-[10px] leading-none text-muted-foreground transition-opacity sm:inline-flex',
                            isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
                          )}
                          aria-hidden
                        >
                          <CornerDownLeft className="size-3" />
                        </kbd>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))
          )}
        </div>
        )}

        {asking ? (
          <div className="flex min-h-10 shrink-0 items-center gap-4 border-t border-border bg-panel px-4 text-[11px] text-muted-foreground sm:px-5">
            <span className="min-w-0 flex-1">Answers come from this site and can be wrong.</span>
            {ask.messages.length ? (
              <button
                type="button"
                onClick={() => {
                  ask.clear()
                  inputRef.current?.focus()
                }}
                className="min-h-10 shrink-0 cursor-pointer font-medium text-foreground underline-offset-4 hover:underline"
              >
                Start over
              </button>
            ) : null}
          </div>
        ) : (
        <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-border bg-panel px-4 py-2 text-[11px] text-muted-foreground sm:px-5">
          <span className="inline-flex items-center gap-1.5">
            <Kbd>
              <ArrowUp className="size-3" aria-hidden />
            </Kbd>
            <Kbd>
              <ArrowDown className="size-3" aria-hidden />
            </Kbd>
            move
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Kbd>
              <CornerDownLeft className="size-3" aria-hidden />
            </Kbd>
            open
          </span>
          <span className="ml-auto hidden items-center gap-1.5 sm:inline-flex">
            <Kbd>⌘K</Kbd>
            toggle
          </span>
        </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

const iconButton = 'grid size-9 shrink-0 cursor-pointer place-items-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground'

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-xs bg-muted px-1 font-mono text-[10px] leading-none text-muted-foreground">
      {children}
    </kbd>
  )
}
