import { ArrowUpRight, Star } from 'lucide-react'
import type { Project } from '#/lib/types'
import { cn } from '#/lib/utils'
import { projectTone, tiltFor, toneFor } from './pastel'

function hrefFor(project: Project) {
  if (project.url) return project.url
  if (project.repo) return `https://github.com/radityaharya/${project.repo}`
  return null
}

/**
 * Chunky pastel sticker tile for a curated project. Deterministic tone + tilt
 * from the project name, dark-mode-safe via the shared `tile` utility.
 */
export function ProjectTile({ project, className }: { project: Project; className?: string }) {
  const href = hrefFor(project)
  const tone = projectTone(project.name)
  const tilt = tiltFor(project.name)
  const topics = project.topics?.slice(0, 4) ?? []

  const body = (
    <>
      {project.coverUrl ? (
        <img
          src={project.coverUrl}
          alt=""
          loading="lazy"
          className="aspect-[16/10] w-full rounded-lg border-[3px] border-ink object-cover object-top"
        />
      ) : null}
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-display text-2xl leading-[1.08] font-normal sm:text-[1.7rem]">{project.name}</h3>
        {href ? (
          <ArrowUpRight
            className="mt-0.5 size-5 shrink-0 stroke-[2.5] transition-transform duration-200 ease-pop group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            aria-hidden
          />
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs font-bold">
        {project.language ? (
          <span className="inline-flex items-center gap-1.5">
            <span className={cn('size-3 rounded-full border-2 border-ink', toneFor(project.language))} aria-hidden />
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
              className="tile-sm rounded-full bg-paper px-2 py-0.5 font-mono text-[11px] font-bold"
            >
              {topic}
            </span>
          ))}
        </div>
      ) : null}
    </>
  )

  const classes = cn(
    'tile pressable group relative flex h-full flex-col gap-3 rounded-[18px] p-5 no-underline sm:p-6',
    tone,
    href && tilt,
    className,
  )

  if (!href) {
    return <article className={classes}>{body}</article>
  }

  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={classes}>
      {body}
    </a>
  )
}

export default ProjectTile
