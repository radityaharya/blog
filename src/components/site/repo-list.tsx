import { useMemo, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Star } from 'lucide-react'
import { reposQuery } from '#/lib/queries'
import type { GithubRepo } from '#/lib/types'
import { cn, compact, timeAgo } from '#/lib/utils'
import { buttonVariants } from '#/components/ui/button'
import { Skeleton } from './skeletons'

/** GitHub's primary language colors, for the little ink-outlined dot. */
const LANG_COLORS: Record<string, string> = {
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Python: '#3572A5',
  Go: '#00ADD8',
  Rust: '#dea584',
  HTML: '#e34c26',
  CSS: '#563d7c',
  SCSS: '#c6538c',
  Shell: '#89e051',
  Java: '#b07219',
  Kotlin: '#A97BFF',
  Swift: '#F05138',
  'C++': '#f34b7d',
  C: '#555555',
  'C#': '#178600',
  Ruby: '#701516',
  PHP: '#4F5D95',
  Lua: '#000080',
  Dockerfile: '#384d54',
  Astro: '#ff5a03',
  Svelte: '#ff3e00',
  Vue: '#41b883',
  Zig: '#ec915c',
  Nix: '#7e7eff',
  Elixir: '#6e4a7e',
  Haskell: '#5e5086',
  Dart: '#00B4AB',
  Jupyter: '#DA5B0B',
  'Jupyter Notebook': '#DA5B0B',
  Markdown: '#083fa1',
  MDX: '#fcb32c',
}

const langColor = (language: string) => LANG_COLORS[language] ?? 'var(--lilac-400)'

type Sort = 'recent' | 'stars'

interface LanguageCount {
  name: string
  count: number
}

function sortRepos(repos: GithubRepo[], sort: Sort) {
  return [...repos].sort((a, b) => {
    // Archived repos always sink to the bottom, whichever sort is active.
    if (a.isArchived !== b.isArchived) return a.isArchived ? 1 : -1
    const pushed = Date.parse(b.pushedAt) - Date.parse(a.pushedAt)
    if (sort === 'stars') return b.stars - a.stars || pushed
    return pushed || b.stars - a.stars
  })
}

/**
 * "More on GitHub": the full public repo list as dense, instant-filterable rows.
 * Forks are left out (the server already drops them), curated projects can be
 * hidden with `exclude`, and archived repos sort after active ones.
 */
export function RepoList({
  exclude,
  githubUrl,
}: {
  /** Curated repo names already shown in the wall above. */
  exclude?: (string | null | undefined)[]
  githubUrl: string
}) {
  const { data, isPending, isError } = useQuery(reposQuery())
  const [language, setLanguage] = useState<string>('all')
  const [sort, setSort] = useState<Sort>('recent')

  const excludeKey = (exclude ?? [])
    .filter((value): value is string => Boolean(value))
    .map((value) => value.trim().toLowerCase())
    .join('|')

  const repos = useMemo(() => {
    const excluded = new Set(excludeKey ? excludeKey.split('|') : [])
    return (data ?? []).filter(
      (repo) => !repo.isFork && !excluded.has(repo.name.toLowerCase()),
    )
  }, [data, excludeKey])

  const languages = useMemo<LanguageCount[]>(() => {
    const counts = new Map<string, number>()
    for (const repo of repos) {
      if (!repo.language) continue
      counts.set(repo.language, (counts.get(repo.language) ?? 0) + 1)
    }
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  }, [repos])

  const activeLanguage =
    language === 'all' || languages.some((item) => item.name === language) ? language : 'all'

  const visible = useMemo(() => {
    const filtered =
      activeLanguage === 'all' ? repos : repos.filter((repo) => repo.language === activeLanguage)
    return sortRepos(filtered, sort)
  }, [repos, activeLanguage, sort])

  return (
    <section className="mb-20" aria-labelledby="more-on-github">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2
            id="more-on-github"
            className="flex flex-wrap items-center gap-3 font-display text-[clamp(1.9rem,1.2rem+2.4vw,2.8rem)] leading-none font-normal"
          >
            More on GitHub
            <span className="tile-sm inline-block rotate-[3deg] rounded-md bg-yellow px-2 py-0.5 font-mono text-base leading-tight font-bold">
              {visible.length}
            </span>
          </h2>
          <p className="mt-3 max-w-lg text-sm font-bold text-text-2">
            Everything else I've been pushing to — filter by language or sort by what's fresh.
          </p>
        </div>
        <a
          href={githubUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ size: 'sm' })}
        >
          GitHub profile
          <ArrowUpRight className="size-3.5 stroke-[2.5]" aria-hidden />
        </a>
      </div>

      {isPending ? (
        <RepoListSkeleton />
      ) : isError || !data ? (
        <div className="panel flex flex-wrap items-center justify-between gap-3 p-5 text-sm font-bold text-text-2">
          <span>Couldn't reach GitHub right now. The repos are still there, promise.</span>
          <a href={githubUrl} target="_blank" rel="noopener noreferrer" className="ink-link">
            Open GitHub
          </a>
        </div>
      ) : repos.length === 0 ? (
        <div className="panel flex flex-wrap items-center justify-between gap-3 p-5 text-sm font-bold text-text-2">
          <span>Nothing public to list here yet — the wall above is the whole workshop.</span>
          <a href={githubUrl} target="_blank" rel="noopener noreferrer" className="ink-link">
            Open GitHub
          </a>
        </div>
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              className="-mx-1 flex flex-wrap gap-2 px-1 py-1 sm:mx-0 sm:px-0"
              role="group"
              aria-label="Filter repositories by language"
            >
              <FilterChip active={activeLanguage === 'all'} onClick={() => setLanguage('all')}>
                All
                <ChipCount>{repos.length}</ChipCount>
              </FilterChip>
              {languages.map((item) => (
                <FilterChip
                  key={item.name}
                  active={activeLanguage === item.name}
                  onClick={() => setLanguage(item.name)}
                >
                  <span
                    className="size-2.5 rounded-full border-2 border-ink"
                    style={{ background: langColor(item.name) }}
                    aria-hidden
                  />
                  {item.name}
                  <ChipCount>{item.count}</ChipCount>
                </FilterChip>
              ))}
            </div>

            <div
              className="flex shrink-0 items-center gap-1 self-start rounded-full border-2 border-line bg-surface p-1 shadow-pop-1 sm:self-auto"
              role="group"
              aria-label="Sort repositories"
            >
              <SortButton active={sort === 'recent'} onClick={() => setSort('recent')}>
                Recent
              </SortButton>
              <SortButton active={sort === 'stars'} onClick={() => setSort('stars')}>
                Stars
              </SortButton>
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="panel p-6 text-center text-sm font-bold text-text-2">
              No {activeLanguage} repos to show.{' '}
              <button
                type="button"
                onClick={() => setLanguage('all')}
                className="ink-link cursor-pointer font-bold"
              >
                Clear the filter
              </button>
            </div>
          ) : (
            <ul
              className="overflow-hidden rounded-[14px] border-[3px] border-line bg-surface shadow-[5px_5px_0_var(--shadow)]"
              aria-label="GitHub repositories"
            >
              {visible.map((repo, index) => (
                <li key={repo.name} className={cn(index > 0 && 'border-t-2 border-line')}>
                  <RepoRow repo={repo} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'pressable inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border-2 border-line px-3 font-mono text-xs font-bold sm:h-8',
        active
          ? 'bg-accent text-ink shadow-pop-1'
          : 'bg-surface text-text shadow-pop-1 hover:bg-surface-2',
      )}
    >
      {children}
    </button>
  )
}

function ChipCount({ children }: { children: ReactNode }) {
  return <span className="text-[10px] opacity-60">{children}</span>
}

function SortButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 cursor-pointer items-center rounded-full px-3 font-mono text-xs font-bold transition-colors sm:h-7',
        active ? 'bg-ink text-paper' : 'text-text-2 hover:bg-surface-2',
      )}
    >
      {children}
    </button>
  )
}

function RepoRow({ repo }: { repo: GithubRepo }) {
  const ago = timeAgo(repo.pushedAt)
  const stars = compact(repo.stars)
  return (
    <a
      href={repo.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-start gap-3 px-4 py-3.5 no-underline transition-colors hover:bg-accent-soft sm:items-center sm:px-5"
    >
      <span
        className="mt-1.5 size-3.5 shrink-0 rounded-full border-2 border-ink sm:mt-0"
        style={{ background: repo.language ? langColor(repo.language) : 'var(--surface-sunken)' }}
        aria-hidden
      />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="truncate leading-snug font-black text-text group-hover:underline group-hover:decoration-accent group-hover:decoration-[3px] group-hover:underline-offset-4">
            {repo.name}
          </span>
          {repo.language ? (
            <span className="font-mono text-[11px] font-bold text-text-3">{repo.language}</span>
          ) : null}
          {repo.isArchived ? (
            <span className="rounded-full border-2 border-line px-1.5 font-mono text-[10px] font-bold leading-tight text-text-2">
              archived
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 line-clamp-1 text-sm leading-relaxed font-medium text-text-2">
          {repo.description ?? 'No description'}
        </span>
        <span className="mt-1 flex items-center gap-3 font-mono text-[11px] font-bold text-text-3 sm:hidden">
          <span className="inline-flex items-center gap-1">
            <Star className="size-3 fill-current stroke-[2.5]" aria-hidden />
            {stars}
          </span>
          <span>{ago}</span>
        </span>
      </span>
      <span className="hidden shrink-0 items-center gap-4 font-mono text-xs font-bold text-text-2 sm:flex">
        <span className="inline-flex items-center gap-1">
          <Star className="size-3.5 fill-current stroke-[2.5]" aria-hidden />
          {stars}
        </span>
        <span className="w-20 text-right text-text-3">{ago}</span>
      </span>
    </a>
  )
}

export function RepoListSkeleton() {
  return (
    <div role="status" aria-label="Loading GitHub repositories">
      <div className="mb-4 flex flex-wrap gap-2">
        {['w-16', 'w-24', 'w-20', 'w-24', 'w-20'].map((width, i) => (
          <Skeleton key={i} className={`h-8 rounded-full ${width}`} />
        ))}
      </div>
      <div className="overflow-hidden rounded-[14px] border-[3px] border-line bg-surface shadow-[5px_5px_0_var(--shadow)]">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className={cn('flex items-center gap-3 px-5 py-4', i > 0 && 'border-t-2 border-line')}>
            <Skeleton className="size-3.5 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-[min(70%,16rem)]" />
              <Skeleton className="h-3.5 w-[min(90%,26rem)]" />
            </div>
            <Skeleton className="hidden h-3.5 w-20 sm:block" />
          </div>
        ))}
      </div>
    </div>
  )
}

export default RepoList
