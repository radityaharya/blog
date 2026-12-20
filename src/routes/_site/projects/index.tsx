import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { projectsQuery } from '#/lib/queries'
import { EmptyState } from '#/components/site/empty-state'
import { Container } from '#/components/site/layout'
import { PageHeader } from '#/components/site/page-header'
import { ProjectsPending } from '#/components/site/pending'
import { ProjectCard } from '#/components/site/project-card'

export const Route = createFileRoute('/_site/projects/')({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(projectsQuery()),
  pendingComponent: ProjectsPending,
  head: () => {
    const title = 'Work — Raditya Harya'
    const description = 'A short list of things I have built: tools, side projects and experiments.'
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
      ],
    }
  },
  component: ProjectsPage,
})

function ProjectsPage() {
  const { data: projects } = useSuspenseQuery(projectsQuery())
  return (
    <Container>
      <PageHeader title="Work" description="A short list of things I have built: tools, side projects and experiments." />
      {projects.length ? (
        <div className="reveal-stagger grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((p, i) => (
            <ProjectCard key={p.id} project={p} index={i} />
          ))}
        </div>
      ) : (
        <EmptyState title="Nothing here yet">
          <p>Projects added in the admin show up here.</p>
        </EmptyState>
      )}
    </Container>
  )
}
