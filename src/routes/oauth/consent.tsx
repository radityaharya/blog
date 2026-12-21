import { useMutation, useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Check, ShieldCheck, X } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Switch } from '#/components/ui/switch'
import { errorMessage } from '#/components/admin/utils'
import { authClient } from '#/lib/auth-client'

const MAIL_SCOPES = ['mail:read', 'mail:write', 'mail:send']

const SCOPE_COPY: Record<string, string> = {
  'mcp:read': 'Read your posts, pages, projects, media and settings',
  'mcp:write': 'Create, edit and delete content and settings',
  'mail:read': 'Read your email',
  'mail:write': 'Move, star and mark your email as read',
  'mail:send': 'Send email as you (up to 25 a day)',
  openid: 'Identify you',
  offline_access: 'Stay connected without asking again',
}

// Scopes the user can switch off. mcp:read stays fixed: /mcp rejects a token without it.
const OPTIONAL_SCOPES = new Set(['mcp:write', ...MAIL_SCOPES])
// Content access starts on. Mail starts off: it is private, and what arrives in it was written by strangers.
const DEFAULT_OFF = new Set(MAIL_SCOPES)

export const Route = createFileRoute('/oauth/consent')({
  // Keep the signed authorization params in the URL: the auth client attaches them to the consent POST.
  validateSearch: (search: Record<string, unknown>): { client_id?: string; scope?: string } => ({
    ...search,
    client_id: typeof search.client_id === 'string' ? search.client_id : undefined,
    scope: typeof search.scope === 'string' ? search.scope : undefined,
  }),
  head: () => ({ meta: [{ title: 'Authorize access' }, { name: 'robots', content: 'noindex, nofollow' }] }),
  component: Consent,
})

interface PublicClient {
  client_name?: string
  client_uri?: string
}

function Consent() {
  const { client_id: clientId, scope } = Route.useSearch()
  const scopes = (scope ?? '').split(' ').filter(Boolean)
  const [off, setOff] = useState<ReadonlySet<string>>(() => new Set(scopes.filter((s) => DEFAULT_OFF.has(s))))
  const toggle = (s: string, on: boolean) =>
    setOff((prev) => {
      const next = new Set(prev)
      if (on) next.delete(s)
      else next.add(s)
      return next
    })

  // The name comes from the server's record of the client, never from the URL.
  const client = useQuery({
    queryKey: ['oauth-client', clientId],
    enabled: !!clientId,
    queryFn: async () => {
      const res = await authClient.$fetch<PublicClient>('/oauth2/public-client', { query: { client_id: clientId } })
      if (res.error) throw new Error(res.error.message || 'Unknown client')
      return res.data
    },
  })

  const decide = useMutation({
    mutationFn: async (accept: boolean) => {
      // Send the accepted subset. The server rejects any scope the client did not ask for.
      const body = accept ? { accept, scope: scopes.filter((s) => !off.has(s)).join(' ') } : { accept }
      const res = await authClient.$fetch<{ url?: string }>('/oauth2/consent', { method: 'POST', body })
      if (res.error) throw new Error(res.error.message || 'Could not complete authorization')
      if (!res.data?.url) throw new Error('No redirect returned')
      return res.data.url
    },
    onSuccess: (url) => {
      window.location.href = url
    },
  })

  const name = client.data?.client_name || 'An MCP client'

  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg px-4 py-14">
      <div className="w-full max-w-sm rounded-lg border border-border bg-surface p-6 text-text">
        <ShieldCheck className="size-8 text-brand-text" aria-hidden="true" />
        <h1 className="mt-4 font-display text-2xl leading-tight">Authorize access</h1>
        <p className="mt-2 text-sm text-text-2">
          <strong className="font-semibold text-text">{client.isLoading ? '…' : name}</strong> wants to manage the content
          on this site.
        </p>

        {scopes.length ? (
          <ul className="mt-4 flex flex-col gap-2">
            {scopes.map((s) =>
              OPTIONAL_SCOPES.has(s) ? (
                <li key={s}>
                  <label className="flex cursor-pointer items-start gap-2 text-sm">
                    <Switch
                      className="mt-px"
                      checked={!off.has(s)}
                      onCheckedChange={(on) => toggle(s, on)}
                      aria-label={SCOPE_COPY[s] ?? s}
                    />
                    <span>
                      {SCOPE_COPY[s] ?? s} <Badge className="ml-1 font-mono">{s}</Badge>
                    </span>
                  </label>
                </li>
              ) : (
                <li key={s} className="flex items-start gap-2 text-sm">
                  <Check className="mt-0.5 size-4 shrink-0 text-brand-text" aria-hidden="true" />
                  <span>
                    {SCOPE_COPY[s] ?? s} <Badge className="ml-1 font-mono">{s}</Badge>
                  </span>
                </li>
              ),
            )}
          </ul>
        ) : null}

        {client.isError || decide.isError ? (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {errorMessage(decide.error ?? client.error)}
          </p>
        ) : null}

        <div className="mt-6 flex gap-2">
          <Button variant="primary" className="flex-1" disabled={decide.isPending || client.isError} onClick={() => decide.mutate(true)}>
            <Check />
            Allow
          </Button>
          <Button className="flex-1" disabled={decide.isPending} onClick={() => decide.mutate(false)}>
            <X />
            Deny
          </Button>
        </div>
        <p className="mt-4 text-xs text-text-2">You can revoke access later by removing the client.</p>
      </div>
    </div>
  )
}
