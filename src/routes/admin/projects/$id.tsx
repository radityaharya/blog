import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { FolderGit2 } from 'lucide-react'
import { AdminPage, EmptyState } from '#/components/admin/kit'
import { ProjectEditor } from '#/components/admin/project-editor'
import { buttonVariants } from '#/components/ui/button'
import { adminProjectsQuery, reposQuery } from '#/lib/queries'

/** /admin/projects/<id>, or /admin/projects/new for a blank one that is only stored on the first save. */
export const Route = createFileRoute('/admin/projects/$id')({
  loader: ({ context: { queryClient } }) => {
    void queryClient.prefetchQuery(reposQuery())
    return queryClient.ensureQueryData(adminProjectsQuery())
  },
  head: ({ params }) => ({ meta: [{ title: `${params.id === 'new' ? 'New' : 'Edit'} project · Admin` }] }),
  component: EditProject,
})

function EditProject() {
  const { id } = Route.useParams()
  const { data: projects } = useSuspenseQuery(adminProjectsQuery())
  const project = projects.find((p) => p.id === id) ?? null
  if (!project && id !== 'new')
    return (
      <AdminPage>
        <EmptyState
          icon={FolderGit2}
          title="This project is gone"
          action={
            <Link to="/admin/projects" className={buttonVariants()}>
              All projects
            </Link>
          }
        >
          It may have been deleted in another tab.
        </EmptyState>
      </AdminPage>
    )
  return <ProjectEditor key={id} project={project} defaultSortOrder={projects.reduce((max, p) => Math.max(max, p.sortOrder), -1) + 1} />
}
