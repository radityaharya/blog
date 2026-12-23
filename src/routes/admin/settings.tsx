import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { AiUsagePanel } from '#/components/admin/ai-usage-panel'
import { AskPanel } from '#/components/admin/ask-panel'
import { IntegrationsPanel } from '#/components/admin/integrations-panel'
import { AdminPage, PageHeader } from '#/components/admin/kit'
import { PasskeysPanel } from '#/components/admin/passkeys-panel'
import { PasswordPanel } from '#/components/admin/password-panel'
import { SettingsForm } from '#/components/admin/settings-form'
import { adminAiUsageQuery, adminAskQuery, adminIntegrationsQuery, adminPasskeysQuery, settingsQuery } from '#/lib/queries'

export const Route = createFileRoute('/admin/settings')({
  validateSearch: (search: Record<string, unknown>) => ({
    connected: typeof search.connected === 'string' ? search.connected : undefined,
    connect_error: typeof search.connect_error === 'string' ? search.connect_error : undefined,
  }),
  // Prefetch, not ensure: if the accounts cannot be read, the rest of the settings still open.
  loader: ({ context: { queryClient } }) =>
    Promise.all([
      queryClient.ensureQueryData(settingsQuery()),
      queryClient.prefetchQuery(adminIntegrationsQuery()),
      queryClient.prefetchQuery(adminAiUsageQuery()),
      queryClient.prefetchQuery(adminAskQuery()),
      queryClient.prefetchQuery(adminPasskeysQuery()),
    ]),
  head: () => ({ meta: [{ title: 'Settings · Admin' }] }),
  component: AdminSettings,
})

function AdminSettings() {
  const { data } = useSuspenseQuery(settingsQuery())
  return (
    <AdminPage>
      <PageHeader title="Settings" description="Saving updates the public site right away." />
      <SettingsForm initial={data}>
        <IntegrationsPanel />
        <AskPanel />
        <AiUsagePanel />
        <PasskeysPanel />
        <PasswordPanel />
      </SettingsForm>
    </AdminPage>
  )
}
