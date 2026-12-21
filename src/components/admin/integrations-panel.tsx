import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useEffect } from 'react'
import { Badge } from '#/components/ui/badge'
import { Button, buttonVariants } from '#/components/ui/button'
import { Switch } from '#/components/ui/switch'
import { useToast } from '#/components/ui/toast'
import { adminIntegrationsQuery, qk } from '#/lib/queries'
import type { IntegrationAccount } from '#/lib/types'
import { adminDisconnectIntegration, adminRefreshIntegrations, adminSetAccountHidden } from '#/server/fns/github'
import { errorMessage } from './utils'

function Account({
  account,
  onRemove,
  busy,
  onToggleShown,
}: {
  account: IntegrationAccount
  onRemove: () => void
  busy: boolean
  onToggleShown?: (shown: boolean) => void
}) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      {account.avatarUrl ? (
        <img src={account.avatarUrl} alt="" width={32} height={32} className="size-8 rounded-full" />
      ) : (
        <span className="size-8 rounded-full bg-muted" />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{account.name ?? account.login}</p>
        <p className="truncate font-mono text-xs text-muted-foreground">@{account.login}</p>
      </div>
      {onToggleShown ? (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Show on site
          <Switch
            checked={!account.hidden}
            disabled={busy}
            onCheckedChange={onToggleShown}
            aria-label={`Show @${account.login} on the site`}
          />
        </label>
      ) : null}
      <Button type="button" variant="ghost" size="icon" aria-label={`Disconnect ${account.login}`} disabled={busy} onClick={onRemove}>
        <Trash2 />
      </Button>
    </li>
  )
}

function Provider({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <div className="p-4 sm:p-5">
      <h3 className="text-base leading-tight font-semibold">{title}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      <div className="mt-3">{children}</div>
    </div>
  )
}

/** Connect/disconnect GitHub accounts (many) and Spotify (one). Reports the OAuth redirect result. */
export function IntegrationsPanel() {
  const { data } = useQuery(adminIntegrationsQuery())
  const queryClient = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as { connected?: string; connect_error?: string }

  useEffect(() => {
    if (!search.connected && !search.connect_error) return
    if (search.connected) {
      const [provider, login] = search.connected.split(':')
      toast.success(`${provider === 'spotify' ? 'Spotify' : 'GitHub'} connected`, login ? `Signed in as ${login}.` : undefined)
    } else toast.error('Could not connect', search.connect_error)
    void queryClient.invalidateQueries({ queryKey: qk.admin })
    void queryClient.invalidateQueries({ queryKey: ['github'] })
    void queryClient.invalidateQueries({ queryKey: ['now-playing'] })
    void navigate({ to: '/admin/settings', search: {} as never, replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.connected, search.connect_error])

  const done = () => {
    void queryClient.invalidateQueries({ queryKey: qk.admin })
    void queryClient.invalidateQueries({ queryKey: ['github'] })
    void queryClient.invalidateQueries({ queryKey: ['now-playing'] })
  }
  const disconnect = useMutation({
    mutationFn: (id: string) => adminDisconnectIntegration({ data: { id } }),
    onSuccess: () => {
      toast.success('Disconnected')
      done()
    },
    onError: (e) => toast.error('Could not disconnect', errorMessage(e)),
  })
  const setShown = useMutation({
    mutationFn: (v: { id: string; shown: boolean }) => adminSetAccountHidden({ data: { id: v.id, hidden: !v.shown } }),
    onSuccess: done,
    onError: (e) => toast.error('Could not update', errorMessage(e)),
  })
  const refresh = useMutation({
    mutationFn: () => adminRefreshIntegrations(),
    onSuccess: () => {
      toast.success('Cache cleared', 'Stats and now playing reload on the next visit.')
      done()
    },
  })

  if (!data)
    return (
      <div className="flex justify-center rounded-lg border border-border p-8">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    )

  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card" aria-labelledby="integrations-title">
      <header className="flex items-center justify-between gap-3 border-b border-border bg-panel px-4 py-3">
        <h2 id="integrations-title" className="text-base leading-tight font-semibold">
          Connections
        </h2>
        <Button type="button" variant="ghost" size="sm" disabled={refresh.isPending} onClick={() => refresh.mutate()}>
          <RefreshCw className={refresh.isPending ? 'animate-spin' : undefined} />
          Refresh data
        </Button>
      </header>

      <div className="divide-y divide-border">
        <Provider
          title="GitHub"
          description="Commits, contributions and languages are added up across every connected account."
        >
          {data.github.usingEnvToken ? (
            <p className="mb-3 rounded-md bg-warning-soft px-3 py-2 text-xs text-warning">
              Using the GITHUB_ACCESS_TOKEN secret until you connect an account.
            </p>
          ) : null}
          {data.github.accounts.length ? (
            <ul className="mb-3 divide-y divide-border">
              {data.github.accounts.map((a) => (
                <Account
                  key={a.id}
                  account={a}
                  busy={disconnect.isPending || setShown.isPending}
                  onRemove={() => disconnect.mutate(a.id)}
                  onToggleShown={(shown) => setShown.mutate({ id: a.id, shown })}
                />
              ))}
            </ul>
          ) : null}
          {data.github.accounts.length ? (
            <p className="mb-3 text-xs text-muted-foreground">
              Turning “Show on site” off hides the handle and avatar. Its numbers still count in the totals.
            </p>
          ) : null}
          {data.github.configured ? (
            <a href="/api/auth/github/start" className={buttonVariants({ size: 'sm' })}>
              <Plus />
              {data.github.accounts.length ? 'Connect another account' : 'Connect GitHub'}
            </a>
          ) : (
            <p className="text-xs text-muted-foreground">
              Set the <code className="font-mono">GITHUB_CLIENT_ID</code> and <code className="font-mono">GITHUB_CLIENT_SECRET</code>{' '}
              secrets. Set the app&rsquo;s callback URL to <code className="font-mono">/api/auth</code> (covers sign-in and connect).
            </p>
          )}
        </Provider>

        <Provider title="Spotify" description="Shows what you are playing, plus top artists, tracks and genres. Reconnect once if top stats are missing: they need the top-read permission.">
          {data.spotify.account ? (
            <ul className="mb-3">
              <Account
                account={data.spotify.account}
                busy={disconnect.isPending}
                onRemove={() => disconnect.mutate(data.spotify.account!.id)}
              />
            </ul>
          ) : null}
          {data.spotify.configured ? (
            <a href="/api/auth/spotify/start" className={buttonVariants({ size: 'sm' })}>
              {data.spotify.account ? 'Reconnect Spotify' : 'Connect Spotify'}
            </a>
          ) : (
            <p className="text-xs text-muted-foreground">
              Set the <code className="font-mono">SPOTIFY_CLIENT_ID</code> and <code className="font-mono">SPOTIFY_CLIENT_SECRET</code>{' '}
              secrets. Redirect URI: <code className="font-mono">/api/auth/spotify/callback</code>
            </p>
          )}
          {data.spotify.account ? <Badge tone="green" className="ml-2">Connected</Badge> : null}
        </Provider>
      </div>
    </section>
  )
}
