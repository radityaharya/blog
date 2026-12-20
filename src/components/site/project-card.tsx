import { ArrowUpRight, Star } from 'lucide-react'
import type { Project } from '#/lib/types'
import { cn } from '#/lib/utils'

export function repoHref(repo: string | null | undefined, githubBase: string) {
  if (!repo) return null
  if (/^https?:\/\//i.test(repo)) return repo
  return repo.includes('/') ? `https://github.com/${repo}` : `${githubBase}/${repo}`
}

function hostOf(href: string) {
  try {
    return new URL(href).hostname.replace(/^www\./, '')
  } catch {
    return href
  }
}

/** Project card: badge, title, one line of copy, one link. `feature` makes it the one lime card in a grid. */
export function ProjectCard({
  project,
  githubBase,
  feature = false,
}: {
  project: Project
  githubBase: string
  feature?: boolean
}) {
  const source = repoHref(project.repo, githubBase)
  const live = project.url?.trim() || null
  const href = live ?? source
  const label = live ? hostOf(live) : source ? 'Source' : null
  const meta = project.language ?? project.topics?.[0] ?? null

  const body = (
    <>
      <div className="flex items-center gap-2">
        {meta ? (
          <span
            className={cn(
              'inline-flex h-[22px] items-center rounded-xs px-2 text-[11.5px] font-semibold',
              feature ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
            )}
          >
            {meta}
          </span>
        ) : null}
        {project.stars ? (
          <span
            className={cn(
              'inline-flex items-center gap-1 font-mono text-xs',
              feature ? 'text-brand-foreground/70' : 'text-muted-foreground',
            )}
          >
            <Star className="size-3" aria-hidden /> {project.stars}
          </span>
        ) : null}
        {href ? (
          <ArrowUpRight
            className={cn(
              'ml-auto size-4 transition-transform duration-[var(--duration-fast)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5',
              feature ? 'text-brand-foreground' : 'text-muted-foreground',
            )}
            aria-hidden
          />
        ) : null}
      </div>
      <h3 className="mt-4 font-display text-2xl leading-tight font-bold tracking-[-0.02em]">{project.name}</h3>
      {project.description ? (
        <p
          className={cn(
            'mt-1.5 line-clamp-3 text-sm leading-[22px]',
            feature ? 'text-brand-foreground/80' : 'text-muted-foreground',
          )}
        >
          {project.description}
        </p>
      ) : null}
      {label ? (
        <p className={cn('mt-auto pt-5 font-mono text-xs', feature ? 'text-brand-foreground/70' : 'text-muted-foreground')}>
          {label}
        </p>
      ) : null}
    </>
  )

  const cls = cn(
    'group flex min-h-48 flex-col rounded-xl border p-4 no-underline transition-colors duration-[var(--duration-fast)]',
    feature
      ? 'border-transparent bg-brand text-brand-foreground'
      : 'border-border bg-card text-foreground hover:border-input',
  )

  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  )
}
