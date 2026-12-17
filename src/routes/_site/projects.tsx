import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { projectsQuery, reposQuery, settingsQuery } from '#/lib/queries'
import { EmptyState } from '#/components/site/empty-state'
import { PageHeader, StickerTitle } from '#/components/site/page-header'
import { ProjectWall } from '#/components/site/project-wall'
import { RepoList } from '#/components/site/repo-list'
import { ProjectsPending } from '#/components/site/skeletons'

export const Route = createFileRoute('/_site/projects')({
  loader: ({ context: { queryClient } }) =>
    Promise.all([
      queryClient.ensureQueryData(projectsQuery()),
      queryClient.prefetchQuery(reposQuery()),
    ]),
  pendingComponent: ProjectsPending,
  head: () => {
    const title = 'Projects — Raditya Harya'
    const description =
      "A wall of things I've built: side projects, tools and experiments, plus everything else I'm pushing to GitHub."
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
    settings.socials
      .find((social) => /github\.com/i.test(social.href))
      ?.href.replace(/\/+$/, '') ?? 'https://github.com/radityaharya'

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <StickerTitle text="Things I've built" word="built" tone="yellow" />
            <span className="tile-sm inline-block shrink-0 rotate-[-4deg] rounded-full bg-cyan px-3 py-1 font-mono text-sm leading-none font-bold sm:text-base">
              {projects.length} {projects.length === 1 ? 'project' : 'projects'}
            </span>
          </span>
        }
        description="Side projects, experiments and tools I've shipped — some polished, some still blinking. Everything else lives over on GitHub."
        sticker="mascot-building"
      />

      {projects.length ? (
        <ProjectWall projects={projects} githubBase={githubBase} />
      ) : (
        <div className="mb-20">
          <EmptyState title="Nothing on the workbench yet" sticker="mascot-confused">
            <p>The curated wall is empty for now — the GitHub list below is still live.</p>
          </EmptyState>
        </div>
      )}

      <RepoList exclude={projects.map((project) => project.repo)} githubUrl={githubBase} />
    </>
  )
}
