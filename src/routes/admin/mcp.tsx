import { createFileRoute } from '@tanstack/react-router'
import { AdminPage, PageHeader } from '#/components/admin/kit'
import { McpPanel } from '#/components/admin/mcp-panel'
import { adminMcpQuery } from '#/lib/queries'

export const Route = createFileRoute('/admin/mcp')({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(adminMcpQuery()),
  head: () => ({ meta: [{ title: 'MCP · Admin' }] }),
  component: AdminMcp,
})

function AdminMcp() {
  return (
    <AdminPage>
      <PageHeader title="MCP" description="Let AI clients read and edit the site. Each one signs in and is approved by you; there is no shared key." />
      <McpPanel />
    </AdminPage>
  )
}
