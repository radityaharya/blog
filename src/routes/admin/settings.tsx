import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { SettingsForm } from '#/components/admin/settings-form'
import { settingsQuery } from '#/lib/queries'

export const Route = createFileRoute('/admin/settings')({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(settingsQuery()),
  head: () => ({ meta: [{ title: 'Settings · Admin' }] }),
  component: AdminSettings,
})

function AdminSettings() {
  const { data } = useSuspenseQuery(settingsQuery())
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div>
        <h1 className="font-display text-3xl leading-none sm:text-4xl">Settings</h1>
        <p className="mt-2 max-w-xl text-sm text-text-2">
          Site identity, hero copy, contact details, social links and what you&rsquo;re up to now. Saving updates
          the public site immediately.
        </p>
      </div>
      <SettingsForm initial={data} />
    </div>
  )
}
