import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Loader2, Plus, RefreshCw, Unplug, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, buttonVariants } from '#/components/ui/button'
import { Switch } from '#/components/ui/switch'
import { useToast } from '#/components/ui/toast'
import { adminIntegrationsQuery, adminSpotifyStatusQuery, qk } from '#/lib/queries'
import type { IntegrationAccount } from '#/lib/types'
import { cn } from '#/lib/utils'
import { adminDisconnectIntegration, adminRefreshIntegrations, adminSetAccountHidden } from '#/server/fns/github'
import { adminImportSpotifyHistory, adminSyncSpotify } from '#/server/fns/spotify'
import { ConfirmDialog } from './confirm-dialog'
import { hintClass, LocalTime, Section, Status } from './kit'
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
        <span className="size-8 shrink-0 rounded-full bg-muted" />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{account.name ?? account.login}</p>
        <p className="truncate font-mono text-xs text-muted-foreground">@{account.login}</p>
      </div>
      {onToggleShown ? (
        <label className="flex cursor-pointer items-center gap-2 text-[13px] text-muted-foreground">
          <span className="max-sm:sr-only">Show on site</span>
          <Switch
            checked={!account.hidden}
            disabled={busy}
            onCheckedChange={onToggleShown}
            aria-label={`Show @${account.login} on the site`}
          />
        </label>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="text-muted-foreground"
        aria-label={`Disconnect ${account.login}`}
        title="Disconnect"
        disabled={busy}
        onClick={onRemove}
      >
        <Unplug />
      </Button>
    </li>
  )
}

function Provider({ title, description, status, children }: { title: string; description: string; status?: ReactNode; children: ReactNode }) {
  return (
    <div className="px-4 py-4 sm:px-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium">{title}</h3>
        {status}
      </div>
      <p className={cn(hintClass, 'mt-0.5')}>{description}</p>
      <div className="mt-3 flex flex-col items-start gap-3">{children}</div>
    </div>
  )
}

interface ExportRow {
  ts?: string
  ms_played?: number
  spotify_track_uri?: string | null
  master_metadata_track_name?: string | null
  master_metadata_album_artist_name?: string | null
  master_metadata_album_album_name?: string | null
}

/** Listening log: sync the latest plays now, or import the "Extended streaming history" export to fill in the past. */
function ListeningLog() {
  const { data } = useQuery(adminSpotifyStatusQuery())
  const queryClient = useQueryClient()
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<string | null>(null)
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: qk.admin })
    void queryClient.invalidateQueries({ queryKey: ['spotify'] })
  }

  const sync = useMutation({
    mutationFn: () => adminSyncSpotify(),
    onSuccess: (r) => {
      toast.success(r.added ? `Logged ${r.added} plays` : 'Nothing new to log')
      refresh()
    },
    onError: (e) => toast.error('Could not sync', errorMessage(e)),
  })

  const importFiles = async (files: FileList) => {
    try {
      // Spotify's files are Streaming_History_Audio_*.json. Only real tracks of at least 30s count (podcasts, video and skips do not).
      const plays: { ts: number; ms: number; id: string; title: string; artist: string; album: string | null }[] = []
      for (const file of Array.from(files)) {
        const rows = JSON.parse(await file.text()) as ExportRow[]
        if (!Array.isArray(rows)) throw new Error(`${file.name} is not a streaming history file`)
        for (const r of rows) {
          const id = r.spotify_track_uri?.split(':').at(-1)
          if (!id || !r.ts || !r.master_metadata_track_name || (r.ms_played ?? 0) < 30_000) continue
          plays.push({
            ts: Date.parse(r.ts),
            ms: r.ms_played!,
            id,
            title: r.master_metadata_track_name,
            artist: r.master_metadata_album_artist_name ?? '',
            album: r.master_metadata_album_album_name ?? null,
          })
        }
      }
      if (!plays.length) throw new Error('No track plays found in those files.')
      let kept = 0
      for (let i = 0; i < plays.length; i += 300) {
        setProgress(`${Math.min(i + 300, plays.length).toLocaleString('en')} of ${plays.length.toLocaleString('en')}`)
        kept += (await adminImportSpotifyHistory({ data: { plays: plays.slice(i, i + 300) } })).kept
      }
      toast.success(`Imported ${kept.toLocaleString('en')} plays`)
      refresh()
    } catch (e) {
      toast.error('Import failed', errorMessage(e))
    } finally {
      setProgress(null)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="w-full border-t border-border pt-4">
      <p className="text-sm font-medium">Listening log</p>
      <p className={cn(hintClass, 'mt-0.5')}>
        {data?.plays ? (
          <>
            {data.plays.toLocaleString('en')} plays since <LocalTime ms={new Date(data.since!).getTime()} format={{ dateStyle: 'medium' }} />.{' '}
          </>
        ) : data ? (
          'Nothing logged yet. '
        ) : null}
        New plays are added every 20 minutes. Spotify only lists the last 50, so older ones come from your data export (Account,
        Privacy, Extended streaming history).
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" disabled={sync.isPending || !!progress} onClick={() => sync.mutate()}>
          {sync.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          Sync now
        </Button>
        <Button size="sm" disabled={!!progress} onClick={() => input.current?.click()}>
          {progress ? <Loader2 className="animate-spin" /> : <Upload />}
          {progress ? `Importing ${progress}` : 'Import history…'}
        </Button>
        <input ref={input} type="file" accept="application/json,.json" multiple hidden onChange={(e) => e.target.files?.length && void importFiles(e.target.files)} />
      </div>
    </div>
  )
}

/** Connect/disconnect GitHub accounts (many) and Spotify (one). Reports the OAuth redirect result. */
export function IntegrationsPanel() {
  const { data, error } = useQuery(adminIntegrationsQuery())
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
  const [leaving, setLeaving] = useState<{ id: string; login: string; provider: string } | null>(null)
  const disconnect = useMutation({
    mutationFn: (id: string) => adminDisconnectIntegration({ data: { id } }),
    onSuccess: () => {
      toast.success('Disconnected')
      setLeaving(null)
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
    onError: (e) => toast.error('Could not refresh', errorMessage(e)),
  })

  const secrets = (id: string, secret: string) => (
    <>
      Add the <code className="font-mono">{id}</code> and <code className="font-mono">{secret}</code> secrets first.
    </>
  )

  return (
    <Section
      id="integrations"
      title="Connections"
      description="Accounts the site reads from. Changes here apply at once."
      flush
      action={
        <Button type="button" variant="ghost" size="sm" disabled={!data || refresh.isPending} onClick={() => refresh.mutate()} title="Clear the cached stats">
          <RefreshCw className={refresh.isPending ? 'animate-spin' : undefined} />
          Refresh data
        </Button>
      }
    >
      {!data ? (
        <div className="border-t border-border px-4 py-8 text-center text-sm text-muted-foreground sm:px-5" role="status">
          {error ? `Could not load the accounts. ${errorMessage(error)}` : 'Loading accounts…'}
        </div>
      ) : (
        <div className="divide-y divide-border border-t border-border">
          <Provider
            title="GitHub"
            status={data.github.accounts.length ? <Status tone="on">Connected</Status> : <Status tone="off">Not connected</Status>}
            description={
              data.github.accounts.length
                ? 'Commits, contributions and languages are added up across accounts. Switching an account off hides its handle and avatar; its numbers still count.'
                : 'Commits, contributions and languages, added up across every connected account.'
            }
          >
            {data.github.usingEnvToken ? (
              <p className="w-full rounded-md bg-warning-soft px-3 py-2 text-[13px]">
                Using the <code className="font-mono text-xs">GITHUB_ACCESS_TOKEN</code> secret until you connect an account.
              </p>
            ) : null}
            {data.github.accounts.length ? (
              <ul className="w-full divide-y divide-border">
                {data.github.accounts.map((a) => (
                  <Account
                    key={a.id}
                    account={a}
                    busy={disconnect.isPending || setShown.isPending}
                    onRemove={() => setLeaving({ id: a.id, login: a.login, provider: 'GitHub' })}
                    onToggleShown={(shown) => setShown.mutate({ id: a.id, shown })}
                  />
                ))}
              </ul>
            ) : null}
            {data.github.configured ? (
              <a href="/api/auth/github/start" className={buttonVariants({ size: 'sm' })}>
                <Plus />
                {data.github.accounts.length ? 'Connect another account' : 'Connect GitHub'}
              </a>
            ) : (
              <p className={hintClass}>
                {secrets('GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET')} The app’s callback URL is <code className="font-mono">/api/auth</code>, which covers
                sign-in and connecting.
              </p>
            )}
          </Provider>

          <Provider
            title="Spotify"
            status={data.spotify.account ? <Status tone="on">Connected</Status> : <Status tone="off">Not connected</Status>}
            description="What you are playing, plus top artists, tracks and genres. If the top lists are missing, reconnect once to grant that permission."
          >
            {data.spotify.account ? (
              <ul className="w-full">
                <Account
                  account={data.spotify.account}
                  busy={disconnect.isPending}
                  onRemove={() => setLeaving({ id: data.spotify.account!.id, login: data.spotify.account!.login, provider: 'Spotify' })}
                />
              </ul>
            ) : null}
            {data.spotify.configured ? (
              <a href="/api/auth/spotify/start" className={buttonVariants({ size: 'sm' })}>
                {data.spotify.account ? 'Reconnect' : 'Connect Spotify'}
              </a>
            ) : (
              <p className={hintClass}>
                {secrets('SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET')} The redirect URI is{' '}
                <code className="font-mono">/api/auth/spotify/callback</code>.
              </p>
            )}
            {data.spotify.account ? <ListeningLog /> : null}
          </Provider>
        </div>
      )}
      <ConfirmDialog
        open={!!leaving}
        onOpenChange={(open) => !open && setLeaving(null)}
        title={`Disconnect ${leaving?.provider ?? 'account'}?`}
        description={`The site stops reading from @${leaving?.login ?? ''}. You can connect it again later.`}
        confirmLabel="Disconnect"
        danger
        pending={disconnect.isPending}
        onConfirm={() => leaving && disconnect.mutate(leaving.id)}
      />
    </Section>
  )
}
