import { ArrowUpRight, GitBranch, Star } from 'lucide-react'
import type { Project } from '#/lib/types'
import { cn } from '#/lib/utils'
import { projectTone, toneFor } from './pastel'

/** Slight alternating tilts; the card straightens when its wrapper is hovered. */
const CARD_TILTS = ['-rotate-[1.3deg]', 'rotate-[0.9deg]', '-rotate-[0.6deg]', 'rotate-[1.2deg]']

/** Where a curated project's source lives. `repo` may be "name" or "owner/name". */
export function repoHref(repo: string | null | undefined, githubBase: string) {
  const value = repo?.trim()
  if (!value) return null
  if (/^https?:\/\//i.test(value)) return value
  if (value.includes('/')) return `https://github.com/${value.replace(/^\/+/, '')}`
  return `${githubBase.replace(/\/$/, '')}/${value}`
}

/**
 * Curated projects as a masonry wall of chunky pastel sticker tiles. Each tile
 * links out to the live site and/or the source repo, so the card itself is not
 * one giant anchor and both destinations stay keyboard reachable.
 */
export function ProjectWall({
  projects,
  githubBase,
}: {
  projects: Project[]
  githubBase: string
}) {
  return (
    <section className="mb-20" aria-label="Curated projects">
      <ul className="columns-1 gap-6 sm:columns-2 lg:columns-3">
        {projects.map((project, index) => (
          <li
            key={project.id}
            className={cn(
              'mb-6 break-inside-avoid transition-transform duration-300 ease-pop hover:rotate-0',
              CARD_TILTS[index % CARD_TILTS.length],
            )}
          >
            <ProjectCard project={project} githubBase={githubBase} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function ProjectCard({ project, githubBase }: { project: Project; githubBase: string }) {
  const source = repoHref(project.repo, githubBase)
  const live = project.url?.trim() || null
  const topics = project.topics?.slice(0, 4) ?? []

  return (
    <article
      className={cn(
        'tile pressable flex h-full flex-col gap-3 rounded-[18px] p-5 sm:p-6',
        projectTone(project.name),
      )}
    >
      {project.coverUrl ? (
        <img
          src={project.coverUrl}
          alt={`${project.name} preview`}
          loading="lazy"
          decoding="async"
          className="aspect-[16/10] w-full rounded-lg border-[3px] border-ink object-cover object-top"
        />
      ) : null}

      <div className="flex items-start justify-between gap-3">
        <h3 className="font-display text-2xl leading-[1.08] font-normal sm:text-[1.7rem]">{project.name}</h3>
        {project.featured ? (
          <span className="tile-sm shrink-0 rotate-[4deg] rounded-full bg-paper px-2 py-0.5 font-mono text-[10px] leading-none font-bold">
            featured
          </span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs font-bold">
        {project.language ? (
          <span className="inline-flex items-center gap-1.5">
            <span
              className={cn('size-3 rounded-full border-2 border-ink', toneFor(project.language))}
              aria-hidden
            />
            {project.language}
          </span>
        ) : null}
        {typeof project.stars === 'number' ? (
          <span className="inline-flex items-center gap-1">
            <Star className="size-3.5 fill-current stroke-[2.5]" aria-hidden />
            {project.stars}
          </span>
        ) : null}
        {project.repo ? <span className="opacity-70">{project.repo}</span> : null}
      </div>

      <p className="flex-1 text-sm leading-relaxed font-bold">{project.description ?? 'No description yet.'}</p>

      {topics.length ? (
        <div className="flex flex-wrap gap-1.5">
          {topics.map((topic) => (
            <span
              key={topic}
              className="tile-sm rounded-full bg-paper px-2 py-0.5 font-mono text-[11px] leading-tight font-bold"
            >
              {topic}
            </span>
          ))}
        </div>
      ) : null}

      {source || live ? (
        <div className="mt-1 flex flex-wrap gap-2">
          {live ? (
            <a
              href={live}
              target="_blank"
              rel="noopener noreferrer"
              className="pressable inline-flex h-9 items-center gap-1.5 rounded-md border-2 border-ink bg-accent px-3 font-mono text-xs font-bold text-ink shadow-[2px_2px_0_var(--ink)]"
            >
              Live site
              <ArrowUpRight className="size-3.5 stroke-[2.5]" aria-hidden />
            </a>
          ) : null}
          {source ? (
            <a
              href={source}
              target="_blank"
              rel="noopener noreferrer"
              className="pressable inline-flex h-9 items-center gap-1.5 rounded-md border-2 border-ink bg-paper px-3 font-mono text-xs font-bold text-ink shadow-[2px_2px_0_var(--ink)]"
            >
              <GitBranch className="size-3.5 stroke-[2.5]" aria-hidden />
              Source
            </a>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}

export default ProjectWall
