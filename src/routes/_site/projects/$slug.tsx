import { Link, createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { ArrowUpRight, Star } from 'lucide-react'
import { projectQuery } from '#/lib/queries'
import { Arrow, Container, TagBadge, monoMeta, sectionGap } from '#/components/site/layout'
import { PagePending } from '#/components/site/pending'
import { ProjectArt } from '#/components/site/project-card'
import { buttonVariants } from '#/components/ui/button'
import { cn } from '#/lib/utils'
import { seo, breadcrumbJsonLd } from '#/lib/seo'
import { Prose } from '#/components/site/prose'

export const Route = createFileRoute('/_site/projects/$slug')({
  loader: ({ params: { slug }, context: { queryClient } }) => queryClient.ensureQueryData(projectQuery(slug)),
  pendingComponent: PagePending,
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [] }
    const path = `/projects/${loaderData.slug}`
    return seo({
      title: loaderData.name,
      description: loaderData.description,
      path,
      image: loaderData.coverUrl,
      jsonLd: [
        breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Work', path: '/projects' }, { name: loaderData.name, path }]),
      ],
    })
  },
  component: ProjectPage,
})

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="mb-1.5 text-[13px] text-muted-foreground">{label}</dt>
      <dd className="text-[17px] font-semibold">{children}</dd>
    </div>
  )
}

function ProjectPage() {
  const { slug } = Route.useParams()
  const { data: p } = useSuspenseQuery(projectQuery(slug))
  const year = p.pushedAt ? new Date(p.pushedAt).getUTCFullYear() : null
  const stack = [p.language, ...(p.topics ?? []).slice(0, 2)].filter(Boolean) as string[]

  return (
    <Container className="pt-10 md:pt-14">
      <Link to="/projects" className="rise group inline-flex items-center gap-1 text-sm text-muted-foreground no-underline hover:text-foreground">
        <span className="inline-block transition-transform duration-[var(--duration-fast)] group-hover:-translate-x-0.5">Work</span>
        <span aria-hidden>/</span>
      </Link>

      <header className="seq mt-5">
        <div className="flex flex-wrap gap-1.5">
          {p.featured ? (
            <span className="inline-flex h-[22px] items-center rounded-xs bg-brand px-2 text-[11.5px] font-semibold text-brand-foreground">
              Featured
            </span>
          ) : null}
          {p.language ? <TagBadge name={p.language} /> : null}
        </div>
        <h1 className="mt-5 font-display text-[clamp(3rem,1.5rem+6vw,5.5rem)] leading-none font-bold tracking-[-0.035em] text-balance">
          {p.name}
        </h1>
        {p.description ? (
          <p className="mt-5 max-w-[640px] text-[clamp(1.125rem,1rem+0.5vw,1.375rem)] leading-[1.45] text-muted-foreground">
            {p.description}
          </p>
        ) : null}
        <div className="mt-7 flex flex-wrap gap-2.5">
          {p.url ? (
            <a href={p.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'ink', size: 'lg' })}>
              Visit site <ArrowUpRight />
            </a>
          ) : null}
          {p.githubUrl ? (
            <a href={p.githubUrl} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'default', size: 'lg' })}>
              View on GitHub
            </a>
          ) : null}
        </div>
      </header>

      <dl className="reveal-stagger mt-10 grid grid-cols-2 gap-x-8 gap-y-6 border-y border-border py-6 md:grid-cols-4">
        {stack.length ? <Fact label="Stack">{stack.join(', ')}</Fact> : null}
        {year ? <Fact label="Last updated">{year}</Fact> : null}
        {p.stars ? (
          <Fact label="Stars">
            <span className="inline-flex items-center gap-1.5">
              <Star className="size-4" aria-hidden /> {p.stars}
            </span>
          </Fact>
        ) : null}
        <Fact label="Status">
          <span className="inline-flex items-center gap-2">
            <span className="size-2 rounded-full bg-brand ring-1 ring-foreground/30" aria-hidden />
            {p.url ? 'Live' : 'Open source'}
          </span>
        </Fact>
      </dl>

      <ProjectArt
        project={p}
        tone="brand"
        className={cn('reveal mt-10 h-[260px] rounded-3xl md:h-[400px] [&>span:first-child]:!text-[clamp(2rem,1rem+4vw,4rem)]', p.coverUrl && 'border border-border')}
      />

      {p.sections.length ? (
        <div className="mt-16 space-y-12 md:mt-24 md:space-y-16">
          {p.sections.map((s, i) => (
            <section key={i} className="reveal grid grid-cols-1 gap-4 md:grid-cols-[260px_minmax(0,1fr)] md:gap-10">
              {s.title ? (
                <h2 className="font-display text-[28px] leading-tight font-bold tracking-[-0.02em]">{s.title}</h2>
              ) : (
                <span />
              )}
              <Prose html={s.html} page={`projects/${p.slug}`} className="prose prose-rh max-w-[680px]" />
            </section>
          ))}
        </div>
      ) : null}

      {p.next ? (
        <section className={cn(sectionGap, 'reveal')} aria-label="Next project">
          <Link
            to="/projects/$slug"
            params={{ slug: p.next.slug }}
            className="group flex items-center justify-between gap-6 rounded-2xl border border-border bg-card p-6 no-underline transition-[border-color,translate] duration-[var(--duration-base)] ease-[var(--ease-out-quick)] hover:-translate-y-0.5 hover:border-input md:p-8"
          >
            <span>
              <span className={monoMeta}>Next project</span>
              <span className="mt-1 block font-display text-[clamp(1.5rem,1.2rem+1vw,2rem)] leading-tight font-bold tracking-[-0.02em]">
                {p.next.name}
              </span>
            </span>
            <Arrow className="size-5 transition-transform duration-[var(--duration-fast)] group-hover:translate-x-1" />
          </Link>
        </section>
      ) : null}
    </Container>
  )
}
