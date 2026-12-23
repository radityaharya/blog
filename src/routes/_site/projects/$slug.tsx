import { Link, createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowUpRight, Star } from 'lucide-react'
import { projectQuery } from '#/lib/queries'
import { AskLine } from '#/components/site/ask'
import { Arrow, ContactBand, Container, SplitSection, monoMeta, sectionGap } from '#/components/site/layout'
import { PagePending } from '#/components/site/pending'
import { ProjectArt, projectYear } from '#/components/site/project-card'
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
    <div className="min-w-0 border-t border-border pt-3.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-medium [overflow-wrap:anywhere]">{children}</dd>
    </div>
  )
}

function ProjectPage() {
  const { slug } = Route.useParams()
  const { data: p } = useSuspenseQuery(projectQuery(slug))
  const year = projectYear(p)
  const stack = [p.language, ...(p.topics ?? []).slice(0, 2)].filter(Boolean) as string[]
  const status = p.url ? 'Live' : p.githubUrl ? 'Open source' : null

  return (
    <Container className="pt-6 md:pt-10">
      <Link to="/projects" className="group rise -ml-1 inline-flex min-h-11 items-center gap-2 px-1 text-[15px] text-muted-foreground no-underline transition-colors hover:text-foreground">
        <ArrowLeft className="size-4 transition-transform duration-(--duration-base) ease-(--ease-out) group-hover:-translate-x-0.5" aria-hidden />
        Work
      </Link>

      <header className="mt-6 grid grid-cols-[minmax(0,1fr)] items-end gap-x-12 gap-y-8 md:mt-10 lg:grid-cols-12">
        <div className="seq min-w-0 lg:col-span-8">
          <h1 className="type-page">{p.name}</h1>
          {p.description ? <p className="type-lead mt-6 max-w-[42rem] text-muted-foreground">{p.description}</p> : null}
        </div>
        <div className="rise flex flex-col gap-2.5 [--d:120ms] sm:flex-row lg:col-span-4 lg:justify-end">
          {p.url ? (
            <a href={p.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'ink', size: 'xl' })}>
              Visit site <ArrowUpRight aria-hidden />
            </a>
          ) : null}
          {p.githubUrl ? (
            <a href={p.githubUrl} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: p.url ? 'default' : 'ink', size: 'xl' })}>
              View on GitHub {p.url ? null : <ArrowUpRight aria-hidden />}
            </a>
          ) : null}
        </div>
      </header>

      <ProjectArt project={p} eager className="rise mt-10 rounded-2xl border border-border [--d:180ms] md:mt-14 md:rounded-3xl" />

      <dl className="reveal-stagger mt-8 grid grid-cols-2 gap-x-6 gap-y-6 max-md:[&>:last-child:nth-child(odd)]:col-span-2 md:mt-10 md:auto-cols-fr md:grid-flow-col md:grid-cols-none">
        {stack.length ? <Fact label="Stack">{stack.join(', ')}</Fact> : null}
        {year ? <Fact label="Last updated">{year}</Fact> : null}
        {p.stars ? (
          <Fact label="Stars">
            <span className="inline-flex items-center gap-1.5">
              <Star className="size-4" aria-hidden /> {p.stars}
            </span>
          </Fact>
        ) : null}
        {status ? <Fact label="Status">{status}</Fact> : null}
      </dl>

      {p.sections.length ? (
        <div className="mt-20 space-y-16 md:mt-32 md:space-y-28">
          {p.sections.map((s, i) => (
            <SplitSection key={i} id={`section-${i}`} title={s.title}>
              <Prose html={s.html} page={`projects/${p.slug}`} className="prose prose-rh prose-case [&>:is(p,ul,ol,h3,h4)]:max-w-[42rem]" />
            </SplitSection>
          ))}
        </div>
      ) : null}

      <AskLine className="mt-20 md:mt-28">{`Ask about ${p.name}`}</AskLine>

      {p.next ? (
        <section className={cn(sectionGap, 'reveal')} aria-label="Next project">
          <Link to="/projects/$slug" params={{ slug: p.next.slug }} className="group block border-t border-border pt-6 no-underline">
            <span className={monoMeta}>Next project</span>
            <span className="mt-4 flex items-end justify-between gap-6">
              <span className="type-page min-w-0 pb-[0.1em]">{p.next.name}</span>
              <Arrow className="mb-[0.6em] size-7 shrink-0 text-muted-foreground group-hover:translate-x-1.5 group-hover:text-foreground md:size-10" />
            </span>
          </Link>
        </section>
      ) : null}
      <ContactBand />
    </Container>
  )
}
