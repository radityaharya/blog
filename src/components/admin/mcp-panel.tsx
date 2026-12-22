import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Check, ChevronRight, Copy, Loader2, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { useToast } from '#/components/ui/toast'
import { adminMcpQuery, qk } from '#/lib/queries'
import { adminDeleteMcpClient, adminSaveMcpOrigins, type McpClientRow } from '#/server/fns/mcp'
import { ConfirmDialog } from './confirm-dialog'
import { Ago, hintClass, labelClass, LeaveGuard, LocalTime, SaveStatus, Section, Status } from './kit'
import { copyText, errorMessage } from './utils'

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  const toast = useToast()
  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(t)
  }, [copied])
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className={labelClass}>{label}</span>
      <div className="flex min-w-0 items-center rounded-lg border border-border bg-panel pl-3">
        <code className="min-w-0 flex-1 py-2.5 font-mono text-[13px] [overflow-wrap:anywhere]">{value}</code>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="mx-1"
          aria-label={copied ? `${label} copied` : `Copy ${label.toLowerCase()}`}
          title="Copy"
          onClick={() =>
            copyText(value).then(
              () => setCopied(true),
              () => toast.error('Could not copy', 'Select the text and copy it by hand.'),
            )
          }
        >
          {copied ? <Check className="text-success" /> : <Copy />}
        </Button>
      </div>
    </div>
  )
}

const ms = (value: string | null) => {
  const t = value ? new Date(value).getTime() : NaN
  return Number.isNaN(t) ? null : t
}

const code = (text: string) => <code className="font-mono text-[0.95em] text-foreground">{text}</code>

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
    <div className="mt-6 flex flex-col gap-4">
      <Section id="connect" title="Connect a client" description="Give a client the server URL. It registers itself, then asks you to approve access.">
        <CopyRow label="Server URL" value={data.resource} />
        <details className="group">
          <summary className="inline-flex min-h-8 touch:min-h-11 cursor-pointer list-none items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
            Addresses for clients that ask for more
          </summary>
          <div className="mt-3 flex flex-col gap-4">
            <CopyRow label="Authorization server" value={data.issuer} />
            <CopyRow label="Resource metadata" value={data.metadataUrl} />
          </div>
        </details>
        <p className={hintClass}>
          You choose what each client gets when you approve it: {code('mcp:read')} and {code('mcp:write')} for content, and {code('mail:read')},{' '}
          {code('mail:write')} and {code('mail:send')} for mail. Mail starts off. A client never sees tools it was not given.
        </p>
      </Section>

      <Section
        id="clients"
        title="Clients"
        description="Every app that has registered. Removing one ends its access right away."
        action={data.clients.length ? <span className="font-mono text-xs text-muted-foreground">{data.clients.length}</span> : null}
        flush
      >
        {data.clients.length ? (
          <ul className="divide-y divide-border border-t border-border">
            {data.clients.map((c) => {
              const created = ms(c.createdAt)
              const used = ms(c.lastUsed)
              return (
                <li key={c.clientId} className="flex items-start gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <p className="min-w-0 truncate text-sm font-medium">{c.name || 'Unnamed client'}</p>
                      <Status tone={c.consents ? 'on' : 'off'}>{c.consents ? 'Approved' : 'Not approved'}</Status>
                    </div>
                    <p className="mt-0.5 text-[13px] text-muted-foreground">
                      {used ? (
                        <>
                          Last used <Ago ms={used} />
                        </>
                      ) : (
                        'Never used'
                      )}
                      {created ? (
                        <>
                          , registered <LocalTime ms={created} format={{ dateStyle: 'medium' }} />
                        </>
                      ) : null}
                    </p>
                    <div className="mt-1.5 flex flex-col gap-0.5 font-mono text-xs text-muted-foreground">
                      <p className="truncate" title={c.clientId}>
                        {c.clientId}
                      </p>
                      {c.redirectUris.map((u) => (
                        <p key={u} className="truncate" title={u}>
                          {u}
                        </p>
                      ))}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:bg-destructive-soft hover:text-destructive-text"
                    aria-label={`Remove ${c.name || c.clientId}`}
                    title="Remove"
                    onClick={() => setRemoving(c)}
                  >
                    <Trash2 />
                  </Button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="border-t border-border px-4 py-8 text-center text-sm text-muted-foreground sm:px-5">No clients yet. They appear here once they connect.</p>
        )}
      </Section>

      <Section
        id="origins"
        title="Browser origins"
        description="Only for clients that run in a web page and call the server from it. Desktop and command-line clients need nothing here."
      >
        {origins.length ? (
          <ul className="flex flex-wrap gap-2">
            {origins.map((o) => (
              <li key={o} className="flex min-w-0 max-w-full items-center rounded-full border border-border pl-3">
                <code className="min-w-0 truncate font-mono text-xs">{o}</code>
                <button
                  type="button"
                  aria-label={`Remove ${o}`}
                  onClick={() => setOrigins((prev) => prev.filter((x) => x !== o))}
                  className="grid size-8 touch:size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">None allowed.</p>
        )}
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            addDraft()
          }}
        >
          <Input
            aria-label="Origin to allow"
            className="min-w-0 flex-1 sm:max-w-sm"
            inputMode="url"
            autoComplete="off"
            placeholder="https://app.example.com"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button type="submit" className="h-10" disabled={!draft.trim()}>
            <Plus />
            Add
          </Button>
        </form>
        <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
          <SaveStatus state={saveOrigins.isPending ? 'saving' : dirty ? (saveOrigins.isError ? 'error' : 'dirty') : 'saved'} />
          <Button type="button" variant="primary" disabled={!dirty || saveOrigins.isPending} onClick={() => saveOrigins.mutate(origins)}>
            {saveOrigins.isPending ? <Loader2 className="animate-spin" /> : null}
            Save
          </Button>
        </div>
      </Section>

      <LeaveGuard when={() => dirty} />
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
