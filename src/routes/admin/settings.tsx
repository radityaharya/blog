import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { IntegrationsPanel } from '#/components/admin/integrations-panel'
import { SettingsForm } from '#/components/admin/settings-form'
import { adminIntegrationsQuery, settingsQuery } from '#/lib/queries'

export const Route = createFileRoute('/admin/settings')({
  validateSearch: (search: Record<string, unknown>) => ({
    connected: typeof search.connected === 'string' ? search.connected : undefined,
    connect_error: typeof search.connect_error === 'string' ? search.connect_error : undefined,
  }),
  loader: ({ context: { queryClient } }) => {
    void queryClient.prefetchQuery(adminIntegrationsQuery())
    return queryClient.ensureQueryData(settingsQuery())
  },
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
          Connections, the blog toggle, hero copy, contact details and social links. Saving updates the public
          site immediately.
        </p>
      </div>
      <div className="mt-6">
        <IntegrationsPanel />
      </div>
      <div className="mt-6">
        <SettingsForm initial={data} />
      </div>
    </div>
  )
}
