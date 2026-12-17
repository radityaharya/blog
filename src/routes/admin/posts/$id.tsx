import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { PostEditor } from '#/components/admin/post-editor'
import { adminPostQuery } from '#/lib/queries'

export const Route = createFileRoute('/admin/posts/$id')({
  loader: ({ context: { queryClient }, params: { id } }) => queryClient.ensureQueryData(adminPostQuery(id)),
  head: () => ({ meta: [{ title: 'Edit post · Admin' }] }),
  component: EditPost,
})

function EditPost() {
  const { id } = Route.useParams()
  const { data } = useSuspenseQuery(adminPostQuery(id))
  return <PostEditor key={id} initial={data} />
}
