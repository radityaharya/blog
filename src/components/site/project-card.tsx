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

export const projectYear = (p: Pick<Project, 'pushedAt'>) => (p.pushedAt ? new Date(p.pushedAt).getUTCFullYear() : null)
export const isCaseStudy = (p: Pick<Project, 'caseStudy'>) => p.caseStudy

const WIDTHS = [480, 800, 1200, 1600]
/** Resized AVIF/WebP from Cloudflare for uploaded bitmaps. Vector covers, other hosts and local dev use the file as is. */
function coverSrcSet(url: string) {
  if (!import.meta.env.PROD || !/^\/media\/.+\.(png|jpe?g|webp)$/i.test(url)) return undefined
  return WIDTHS.map((w) => `/cdn-cgi/image/width=${w},format=auto,quality=82,fit=scale-down,onerror=redirect${url} ${w}w`).join(', ')
}

/** 16:9 cover on ink, the ratio every cover is drawn at. Without one, the project's name fills the frame. */
export function ProjectArt({
  project,
  className,
  imgClassName,
  eager,
  sizes = '(min-width: 1280px) 1184px, 100vw',
}: {
  project: Pick<Project, 'name' | 'coverUrl'>
  className?: string
  imgClassName?: string
  eager?: boolean
  sizes?: string
}) {
  return (
    <div className={cn('relative aspect-video overflow-hidden bg-[#12110E]', className)}>
      {project.coverUrl ? (
        <img
          // Before `src`, so the browser never starts the full-size file.
          sizes={sizes}
          srcSet={coverSrcSet(project.coverUrl)}
          src={project.coverUrl}
          alt=""
          width={1600}
          height={900}
          loading={eager ? 'eager' : 'lazy'}
          fetchPriority={eager ? 'high' : undefined}
          decoding="async"
          // 2px past the frame on every side: exported covers often carry a light hairline on their outer pixels.
          className={cn('absolute -inset-0.5 size-[calc(100%+4px)] max-w-none object-cover object-top', imgClassName)}
        />
      ) : (
        <span aria-hidden className="type-title absolute inset-0 flex items-end p-6 text-[#F3F1EA] [overflow-wrap:anywhere]">
          {project.name}
        </span>
      )}
    </div>
  )
}

/** Language, year and stars on one mono line. */
export function ProjectMeta({ project, className }: { project: Project; className?: string }) {
  const parts = [project.language, projectYear(project)].filter(Boolean)
  if (!parts.length && !project.stars) return null
  return (
    <p className={cn('type-meta flex flex-wrap items-center gap-x-3 gap-y-1', className)}>
      {parts.map((p) => (
        <span key={String(p)}>{p}</span>
      ))}
      {project.stars ? (
        <span className="inline-flex items-center gap-1">
          <Star className="size-3.5" aria-hidden />
          <span className="sr-only">Stars: </span>
          {project.stars}
        </span>
      ) : null}
    </p>
  )
}

const zoom = 'transition-transform duration-(--duration-enter) ease-(--ease-out) group-hover:scale-[1.02]'

/**
 * Project card. `lead` runs full width with the art beside the text (stacked on small screens).
 * `ink` is the one dark card in a group, so a row never reads as copies of the same card.
 */
export function ProjectCard({
  project,
  lead = false,
  ink = false,
  priority = false,
  heading: H = 'h3',
}: {
  project: Project
  lead?: boolean
  ink?: boolean
  /** Near the top of the page: load the art straight away. */
  priority?: boolean
  heading?: 'h2' | 'h3'
}) {
  const year = projectYear(project)
  const quiet = ink ? 'text-[#B9B4A7]' : 'text-muted-foreground'
  return (
    <Link
      to="/projects/$slug"
      params={{ slug: project.slug }}
      className={cn(
        'group surface card-link grid min-w-0 grid-cols-[minmax(0,1fr)] content-start overflow-hidden',
        ink && 'border-transparent bg-[#16140F] text-[#F5F3EE] dark:bg-[#2A2822]',
        lead && 'lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]',
      )}
    >
      <ProjectArt
        project={project}
        eager={priority}
        sizes={lead ? '(min-width: 1280px) 690px, (min-width: 1024px) 58vw, 100vw' : '(min-width: 1280px) 580px, (min-width: 768px) 50vw, 100vw'}
        className={cn('border-b', ink ? 'border-[#2E2B25]' : 'border-border', lead && 'lg:aspect-auto lg:min-h-[26rem] lg:border-r lg:border-b-0')}
        imgClassName={cn(zoom, lead && 'object-center')}
      />
      <div className={cn('flex min-w-0 flex-col p-5 md:p-7', lead && 'lg:p-10')}>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {lead ? (
            <span className="inline-flex h-6 items-center rounded-xs bg-primary px-2 text-xs font-semibold text-primary-foreground">Featured</span>
          ) : null}
          {project.language ? <TagBadge name={project.language} /> : null}
          <span className={cn('type-meta ml-auto inline-flex items-center gap-3', quiet)}>
            {project.stars ? (
              <span className="inline-flex items-center gap-1">
                <Star className="size-3.5" aria-hidden />
                <span className="sr-only">Stars: </span>
                {project.stars}
              </span>
            ) : null}
            {year}
          </span>
        </div>
        <H className={cn('mt-4', lead ? 'type-section lg:mt-auto lg:pt-10' : 'type-title')}>{project.name}</H>
        {project.description ? (
          <p className={cn('mt-3', quiet, lead ? 'text-[1.0625rem] leading-7' : 'line-clamp-4 leading-[1.6]')}>{project.description}</p>
        ) : null}
        <span className={cn('inline-flex items-center gap-1.5 pt-6 text-[15px] font-medium', ink ? 'text-brand' : 'text-brand-text', !lead && 'mt-auto')}>
          <span className="link-line">{isCaseStudy(project) ? 'Case study' : 'View project'}</span>
          <Arrow className="group-hover:translate-x-1" />
        </span>
      </div>
    </Link>
  )
}

/** First project leads at full width, the rest pair up beneath it, and the last card is the dark one. */
export function ProjectGrid({ projects, heading, priority }: { projects: Project[]; heading?: 'h2' | 'h3'; priority?: boolean }) {
  const lead = projects.length % 2 === 1
  return (
    <div className="reveal-stagger grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2 md:gap-6">
      {projects.map((p, i) => (
        <div key={p.id} className={cn('grid min-w-0', lead && i === 0 && 'md:col-span-2')}>
          <ProjectCard project={p} lead={lead && i === 0} ink={projects.length > 1 && i === projects.length - 1} priority={priority && i === 0} heading={heading} />
        </div>
      ))}
    </div>
  )
}
