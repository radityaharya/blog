import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { projectsQuery, settingsQuery } from '#/lib/queries'
import { EmptyState } from '#/components/site/empty-state'
import { PageHeader } from '#/components/site/page-header'
import { ProjectsPending } from '#/components/site/pending'
import { ProjectCard } from '#/components/site/project-card'

export const Route = createFileRoute('/_site/projects')({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(projectsQuery()),
  pendingComponent: ProjectsPending,
  head: () => {
    const title = 'Projects — Raditya Harya'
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
  const { data: settings } = useSuspenseQuery(settingsQuery())
  const githubBase =
    settings.socials.find((l) => /github\.com/i.test(l.href))?.href.replace(/\/+$/, '') ?? 'https://github.com/radityaharya'

  return (
    <>
      <PageHeader title="Projects" description="A short list of things I have built: tools, side projects and experiments." />
      {projects.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p, i) => (
            <ProjectCard key={p.id} project={p} githubBase={githubBase} feature={i === 0 && p.featured} />
          ))}
        </div>
      ) : (
        <EmptyState title="Nothing here yet">
          <p>Projects added in the admin show up here.</p>
        </EmptyState>
      )}
    </>
  )
}
