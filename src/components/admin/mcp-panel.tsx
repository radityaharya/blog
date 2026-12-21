import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Check, Copy, Loader2, Plus, Save, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { useToast } from '#/components/ui/toast'
import { adminMcpQuery, qk } from '#/lib/queries'
import { adminDeleteMcpClient, adminSaveMcpOrigins, type McpClientRow } from '#/server/fns/mcp'
import { ConfirmDialog } from './confirm-dialog'
import { errorMessage } from './utils'

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card">
      <header className="border-b border-border bg-panel px-4 py-3">
        <h2 className="text-base leading-tight font-semibold">{title}</h2>
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      </header>
      <div className="p-4">{children}</div>
    </section>
  )
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-text-2">{label}</span>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md border border-border bg-muted px-3 py-2 font-mono text-xs">{value}</code>
        <Button
          type="button"
          size="icon"
          aria-label={`Copy ${label}`}
          onClick={() => {
            void navigator.clipboard.writeText(value)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          }}
        >
          {copied ? <Check /> : <Copy />}
        </Button>
      </div>
    </div>
  )
}

function when(value: string | null) {
  if (!value) return 'never'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? 'never' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export function McpPanel() {
  const { data } = useSuspenseQuery(adminMcpQuery())
  const queryClient = useQueryClient()
  const toast = useToast()
  const [origins, setOrigins] = useState(data.origins)
  const [draft, setDraft] = useState('')
  const [removing, setRemoving] = useState<McpClientRow | null>(null)

  const refresh = () => queryClient.invalidateQueries({ queryKey: [...qk.admin, 'mcp'] })
  const dirty = JSON.stringify(origins) !== JSON.stringify(data.origins)

  const saveOrigins = useMutation({
    mutationFn: (next: string[]) => adminSaveMcpOrigins({ data: { origins: next } }),
    onSuccess: (res) => {
      setOrigins(res.origins)
      toast.success('Origins saved')
      void refresh()
    },
    onError: (e) => toast.error('Could not save', errorMessage(e)),
  })
  const removeClient = useMutation({
    mutationFn: (clientId: string) => adminDeleteMcpClient({ data: { clientId } }),
    onSuccess: () => {
      toast.success('Client removed', 'Its tokens stop working immediately.')
      setRemoving(null)
      void refresh()
    },
    onError: (e) => toast.error('Could not remove', errorMessage(e)),
  })

  const addDraft = () => {
    const v = draft.trim()
    if (!v) return
    setOrigins((prev) => (prev.includes(v) ? prev : [...prev, v]))
    setDraft('')
  }

  return (
    <div className="flex flex-col gap-6">
      <Section title="Connect a client" description="Point an MCP client at the server URL. It registers itself and asks you to approve access.">
        <div className="grid gap-4">
          <CopyRow label="Server URL" value={data.resource} />
          <CopyRow label="Authorization server" value={data.issuer} />
          <CopyRow label="Resource metadata" value={data.metadataUrl} />
          <p className="text-xs text-muted-foreground">
            Content access is <code className="font-mono">mcp:read</code> and <code className="font-mono">mcp:write</code>. Mail has its own
            switches on the consent screen (<code className="font-mono">mail:read</code>, <code className="font-mono">mail:write</code>,{' '}
            <code className="font-mono">mail:send</code>), all off until you turn them on. A grant never sees tools for a scope it was not given.
          </p>
        </div>
      </Section>

      <Section
        title="Allowed browser origins"
        description="Redirect URIs need no setup: clients register their own. This list is for browser-based clients that call the server from a web page (CORS), for example https://hm.radityaharya.com."
      >
        {origins.length ? (
          <ul className="mb-3 divide-y divide-border rounded-md border border-border">
            {origins.map((o) => (
              <li key={o} className="flex items-center gap-2 px-3 py-2">
                <code className="min-w-0 flex-1 truncate font-mono text-xs">{o}</code>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${o}`}
                  onClick={() => setOrigins((prev) => prev.filter((x) => x !== o))}
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-3 text-xs text-muted-foreground">No browser origins allowed. Desktop and CLI clients are unaffected.</p>
        )}
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            addDraft()
          }}
        >
          <Input
            aria-label="Origin"
            className="min-w-0 flex-1 basis-64"
            placeholder="https://hm.radityaharya.com"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button type="submit" disabled={!draft.trim()}>
            <Plus />
            Add
          </Button>
          <Button type="button" variant="primary" disabled={!dirty || saveOrigins.isPending} onClick={() => saveOrigins.mutate(origins)}>
            {saveOrigins.isPending ? <Loader2 className="animate-spin" /> : <Save />}
            Save
          </Button>
        </form>
      </Section>

      <Section title="Registered clients" description="Every app that has registered itself. Removing one revokes its tokens and consent.">
        {data.clients.length ? (
          <ul className="divide-y divide-border">
            {data.clients.map((c) => (
              <li key={c.clientId} className="flex items-start gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    <span className="truncate">{c.name || 'Unnamed client'}</span>
                    {c.consents ? <Badge tone="green">Approved</Badge> : <Badge tone="outline">Not approved</Badge>}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">{c.clientId}</p>
                  {c.redirectUris.map((u) => (
                    <p key={u} className="truncate font-mono text-xs text-text-2">
                      {u}
                    </p>
                  ))}
                  <p className="mt-1 text-xs text-muted-foreground">
                    Registered {when(c.createdAt)} · last token {when(c.lastUsed)}
                  </p>
                </div>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${c.name ?? c.clientId}`} onClick={() => setRemoving(c)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">No clients yet.</p>
        )}
      </Section>

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove this client?"
        description={`${removing?.name ?? removing?.clientId} will lose access and must be approved again.`}
        confirmLabel="Remove"
        danger
        pending={removeClient.isPending}
        onConfirm={() => removing && removeClient.mutate(removing.clientId)}
      />
    </div>
  )
}
