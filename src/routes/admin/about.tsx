import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { AboutForm } from '#/components/admin/about-form'
import { adminAboutQuery } from '#/lib/queries'

export const Route = createFileRoute('/admin/about')({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(adminAboutQuery()),
  head: () => ({ meta: [{ title: 'About · Admin' }] }),
  component: AdminAbout,
})

function AdminAbout() {
  const { data } = useSuspenseQuery(adminAboutQuery())
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="font-display text-3xl leading-none sm:text-4xl">About page</h1>
      <p className="mt-2 max-w-xl text-sm text-text-2">
        Every line on /about lives here: headline, intro, facts, what you do, experience and tools.
      </p>
      <AboutForm initial={data} />
    </div>
  )
}
