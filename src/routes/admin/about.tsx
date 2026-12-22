import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { AboutForm } from '#/components/admin/about-form'
import { AdminPage, PageHeader } from '#/components/admin/kit'
import { adminAboutQuery } from '#/lib/queries'

export const Route = createFileRoute('/admin/about')({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(adminAboutQuery()),
  head: () => ({ meta: [{ title: 'About · Admin' }] }),
  component: AdminAbout,
})

function AdminAbout() {
  const { data } = useSuspenseQuery(adminAboutQuery())
  return (
    <AdminPage>
      <PageHeader title="About" description="Everything on the About page, in the order it appears there." />
      <AboutForm initial={data} />
    </AdminPage>
  )
}
