import { Link, createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { projectsQuery } from '#/lib/queries'
import { EmptyState } from '#/components/site/empty-state'
import { Arrow, ContactBand, Container, SectionHead, sectionGap } from '#/components/site/layout'
import { PageHeader } from '#/components/site/page-header'
import { ProjectsPending } from '#/components/site/pending'
import { ProjectGrid, ProjectMeta, isCaseStudy } from '#/components/site/project-card'
import type { Project } from '#/lib/types'
import { seo, pageJsonLd, ogImagePath } from '#/lib/seo'

export const Route = createFileRoute('/_site/projects/')({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(projectsQuery()),
  pendingComponent: ProjectsPending,
  head: () => {
    const description = 'A short list of things I have built: tools, side projects and experiments.'
    return seo({
      title: 'Work',
      description,
      path: '/projects',
      image: ogImagePath('site-work'),
      jsonLd: [pageJsonLd({ title: 'Work', description, path: '/projects' })],
    })
  },
  component: ProjectsPage,
})

/** Smaller projects as an index: name, one line, facts. */
function ProjectRow({ project }: { project: Project }) {
  return (
    <li className="border-t border-border last:border-b">
      <Link
        to="/projects/$slug"
        params={{ slug: project.slug }}
        className="group grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 gap-y-2 py-7 no-underline md:grid-cols-12 md:py-8"
      >
        <h3 className="type-title transition-transform duration-(--duration-base) ease-(--ease-out) group-hover:translate-x-1.5 md:col-span-4">{project.name}</h3>
        <p className="col-span-2 row-start-2 line-clamp-3 max-w-[60ch] text-muted-foreground md:col-span-5 md:row-start-auto">{project.description}</p>
        <ProjectMeta project={project} className="col-span-2 row-start-3 md:col-span-2 md:row-start-auto" />
        <Arrow className="self-center justify-self-end text-muted-foreground group-hover:translate-x-1 group-hover:text-foreground" />
      </Link>
    </li>
  )
}

/** Case studies lead. Projects without a write-up follow as an index, so the grid never carries an empty page. */
function ProjectsPage() {
  const { data: projects } = useSuspenseQuery(projectsQuery())
  const studies = projects.filter(isCaseStudy)
  const cards = studies.length ? studies : projects
  const rows = studies.length ? projects.filter((p) => !isCaseStudy(p)) : []
  return (
    <Container>
      <PageHeader title="Work" description="A short list of things I have built: tools, side projects and experiments." />
      {cards.length ? (
        <ProjectGrid projects={cards} heading="h2" priority />
      ) : (
        <EmptyState title="Nothing here yet">
          <p>Projects added in the admin show up here.</p>
        </EmptyState>
      )}
      {rows.length ? (
        <section aria-labelledby="more-title" className={sectionGap}>
          <SectionHead id="more-title" title="More projects" />
          <ul className="reveal-stagger">
            {rows.map((p) => (
              <ProjectRow key={p.id} project={p} />
            ))}
          </ul>
        </section>
      ) : null}
      <ContactBand />
    </Container>
  )
}
