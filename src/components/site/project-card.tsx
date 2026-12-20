import { Link } from '@tanstack/react-router'
import { Star } from 'lucide-react'
import type { Project } from '#/lib/types'
import { cn } from '#/lib/utils'
import { Arrow, TagBadge } from './layout'

export function repoHref(repo: string | null | undefined, githubBase: string) {
  if (!repo) return null
  if (/^https?:\/\//i.test(repo)) return repo
  return repo.includes('/') ? `https://github.com/${repo}` : `${githubBase}/${repo}`
}

export type ArtTone = 'brand' | 'paper' | 'ink'

/** Card header art. Lime for the one featured card, paper and ink variants otherwise. */
export function ProjectArt({
  project,
  tone,
  className,
}: {
  project: Pick<Project, 'name' | 'coverUrl' | 'language'>
  tone: ArtTone
  className?: string
}) {
  const base = 'flex items-center justify-center overflow-hidden'
  if (project.coverUrl) {
    return (
      <div className={cn(base, 'bg-panel', className)}>
        <img src={project.coverUrl} alt="" loading="lazy" className="size-full object-cover" />
      </div>
    )
  }
  if (tone === 'brand')
    return (
      <div className={cn(base, 'flex-col gap-1.5 bg-brand text-brand-foreground', className)}>
        <span className="px-6 text-center font-mono text-[clamp(1.25rem,1rem+0.8vw,1.75rem)] leading-tight font-semibold tracking-[0.02em] text-balance [overflow-wrap:anywhere]">
          {project.name.toLowerCase().replace(/\s+/g, '-')}
        </span>
        {project.language ? <span className="text-[13px] font-semibold">{project.language}</span> : null}
      </div>
    )
  if (tone === 'ink')
    return (
      <div className={cn(base, 'border-b border-[#2E2B25]', className)}>
        <svg viewBox="0 0 120 120" width="132" height="132" aria-hidden fill="#F3F1EA">
          <rect x="0" y="0" width="34" height="34" rx="6" />
          <rect x="86" y="0" width="34" height="34" rx="6" />
          <rect x="0" y="86" width="34" height="34" rx="6" />
          <rect x="9" y="9" width="16" height="16" rx="3" fill="#16140F" />
          <rect x="95" y="9" width="16" height="16" rx="3" fill="#16140F" />
          <rect x="9" y="95" width="16" height="16" rx="3" fill="#16140F" />
          <g fill="#C9F25D">
            {[[50, 8], [66, 20], [50, 36], [8, 54], [28, 66], [54, 58], [74, 72], [96, 54], [112, 70], [60, 94], [78, 110], [100, 96], [112, 112], [44, 112]].map(([cx, cy]) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="5" />
            ))}
          </g>
        </svg>
      </div>
    )
  return (
    <div className={cn(base, 'border-b border-border bg-panel', className)}>
      <svg viewBox="0 0 220 160" width="220" height="160" aria-hidden>
        <g stroke="var(--input)" strokeWidth="1.5">
          <line x1="110" y1="80" x2="40" y2="30" />
          <line x1="110" y1="80" x2="180" y2="30" />
          <line x1="110" y1="80" x2="30" y2="110" />
          <line x1="110" y1="80" x2="190" y2="110" />
          <line x1="110" y1="80" x2="110" y2="146" />
        </g>
        <circle cx="110" cy="80" r="26" fill="var(--foreground)" />
        <circle cx="110" cy="80" r="9" fill="var(--brand)" />
        <g fill="var(--aqua)">
          <circle cx="40" cy="30" r="12" />
          <circle cx="180" cy="30" r="12" />
          <circle cx="30" cy="110" r="12" />
          <circle cx="190" cy="110" r="12" />
          <circle cx="110" cy="146" r="12" />
        </g>
      </svg>
    </div>
  )
}

/** Project card: art header, badges, title, one line, link. `index` picks the art; only index 0 is lime. */
export function ProjectCard({ project, index = 0 }: { project: Project; index?: number }) {
  const tone: ArtTone = index === 0 ? 'brand' : index % 2 === 1 ? 'paper' : 'ink'
  const ink = tone === 'ink'
  return (
    <Link
      to="/projects/$slug"
      params={{ slug: project.slug }}
      className={cn(
        'group flex flex-col overflow-hidden rounded-2xl border no-underline transition-[border-color,translate] duration-[var(--duration-base)] ease-[var(--ease-out-quick)] hover:-translate-y-1',
        ink
          ? 'border-transparent bg-[#16140F] text-[#F5F3EE] dark:bg-[#2A2822]'
          : 'border-border bg-card text-foreground hover:border-input',
      )}
    >
      <div className="overflow-hidden">
        <ProjectArt
          project={project}
          tone={tone}
          className="h-[210px] transition-transform duration-[var(--duration-slow)] ease-[var(--ease-out-quick)] group-hover:scale-[1.04]"
        />
      </div>
      <div className="flex flex-1 flex-col p-5 pb-[22px]">
        <div className="flex flex-wrap items-center gap-1.5">
          {index === 0 ? (
            <span className="inline-flex h-[22px] items-center rounded-xs bg-primary px-2 text-[11.5px] font-semibold text-primary-foreground">
              Featured
            </span>
          ) : null}
          {project.language ? <TagBadge name={project.language} /> : null}
          {project.stars ? (
            <span className={cn('ml-auto inline-flex items-center gap-1 font-mono text-xs', ink ? 'text-[#B9B4A7]' : 'text-muted-foreground')}>
              <Star className="size-3" aria-hidden /> {project.stars}
            </span>
          ) : null}
        </div>
        <h3 className="mt-3.5 mb-1.5 font-display text-2xl leading-tight font-bold tracking-[-0.02em]">{project.name}</h3>
        {project.description ? (
          <p className={cn('line-clamp-3 text-[15px] leading-6', ink ? 'text-[#B9B4A7]' : 'text-muted-foreground')}>
            {project.description}
          </p>
        ) : null}
        <span
          className={cn(
            'mt-auto inline-flex items-center gap-1.5 pt-3.5 text-[15px] font-medium',
            ink ? 'text-brand' : 'text-brand-text',
          )}
        >
          {project.body.trim() ? 'Case study' : 'View project'}
          <Arrow className="transition-transform duration-[var(--duration-fast)] group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  )
}
