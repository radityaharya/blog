import { createFileRoute } from '@tanstack/react-router'
import { McpPanel } from '#/components/admin/mcp-panel'
import { adminMcpQuery } from '#/lib/queries'

export const Route = createFileRoute('/admin/mcp')({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(adminMcpQuery()),
  head: () => ({ meta: [{ title: 'MCP · Admin' }] }),
  component: AdminMcp,
})

function AdminMcp() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="font-display text-3xl leading-none sm:text-4xl">MCP</h1>
      <p className="mt-2 max-w-xl text-sm text-text-2">
        Let AI clients read and edit the site over the Model Context Protocol. Access goes through OAuth: nothing here is a shared key.
      </p>
      <div className="mt-6">
        <McpPanel />
      </div>
    </div>
  )
}
