import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { PageEditor } from '#/components/admin/page-editor'
import { adminPageQuery } from '#/lib/queries'

export const Route = createFileRoute('/admin/pages/$slug')({
  loader: ({ context: { queryClient }, params: { slug } }) =>
    queryClient.ensureQueryData(adminPageQuery(slug)),
  head: () => ({ meta: [{ title: 'Edit page · Admin' }] }),
  component: EditPage,
})

function EditPage() {
  const { slug } = Route.useParams()
  const { data } = useSuspenseQuery(adminPageQuery(slug))
  return <PageEditor key={slug} initial={data} />
}
