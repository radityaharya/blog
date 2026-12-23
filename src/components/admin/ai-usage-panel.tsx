import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { useToast } from '#/components/ui/toast'
import { adminAiUsageQuery, aiUsageQuery, qk } from '#/lib/queries'
import type { AiUsageState } from '#/lib/types'
import { adminConnectAiUsage, adminDisconnectAiUsage, adminShowAiUsage } from '#/server/fns/ai-usage'
import { ConfirmDialog } from './confirm-dialog'
import { FormField, Section, Status, ToggleRow } from './kit'
import { errorMessage } from './utils'

/** Connect cliproxy for the Tokenmaxxing card on the home page. */
export function AiUsagePanel() {
  const { data, error } = useQuery(adminAiUsageQuery())
  return (
    <Section
      id="ai-usage"
      title="AI usage"
      description="Your five most used models from cliproxy, on the home page. Numbers refresh every 15 minutes."
      action={data ? <Status tone={data.connected ? 'on' : 'off'}>{data.connected ? 'Connected' : 'Not connected'}</Status> : null}
    >
      {data ? (
        <Connection key={data.url} state={data} />
      ) : (
        <p className="text-sm text-muted-foreground" role="status">
          {error ? `Could not load this. ${errorMessage(error)}` : 'Loading…'}
        </p>
      )}
    </Section>
  )
}

function Connection({ state }: { state: AiUsageState }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [url, setUrl] = useState(state.url)
  const [key, setKey] = useState('')
  const [leaving, setLeaving] = useState(false)
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.admin }),
      queryClient.invalidateQueries({ queryKey: aiUsageQuery().queryKey }),
    ])

  const connect = useMutation({
    mutationFn: () => adminConnectAiUsage({ data: { url: url.trim(), key: key.trim() } }),
    onSuccess: () => {
      setKey('')
      toast.success('cliproxy connected')
      return refresh()
    },
  })
  const show = useMutation({
    mutationFn: (shown: boolean) => adminShowAiUsage({ data: { shown } }),
    onSuccess: refresh,
    onError: (e) => toast.error('Could not update', errorMessage(e)),
  })
  const disconnect = useMutation({
    mutationFn: () => adminDisconnectAiUsage(),
    onSuccess: () => {
      setLeaving(false)
      toast.success('Disconnected')
      return refresh()
    },
    onError: (e) => toast.error('Could not disconnect', errorMessage(e)),
  })

  const validUrl = URL.canParse(url.trim())
  return (
    <>
      {state.connected ? (
        <ToggleRow
          id="ai-usage-shown"
          title="Show on the home page"
          description="Model names, token counts and their value at API list prices. Never what you actually pay."
          checked={show.isPending ? show.variables : state.shown}
          onCheckedChange={(shown) => show.mutate(shown)}
        />
      ) : null}
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!connect.isPending) connect.mutate()
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Endpoint" htmlFor="ai-usage-url">
            <Input
              id="ai-usage-url"
              type="url"
              inputMode="url"
              autoComplete="off"
              maxLength={300}
              placeholder="https://proxy.example.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={connect.isPending}
            />
          </FormField>
          <FormField label="Management key" htmlFor="ai-usage-key" hint="Stored encrypted and never shown again.">
            <Input
              id="ai-usage-key"
              type="password"
              autoComplete="new-password"
              maxLength={500}
              placeholder={state.connected ? 'Saved. Enter a new one to replace it.' : undefined}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              disabled={connect.isPending}
            />
          </FormField>
        </div>
        {connect.isError ? (
          <p role="alert" className="text-sm font-medium text-destructive-text">
            {errorMessage(connect.error)}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={connect.isPending || !validUrl || (!key.trim() && !state.connected)}>
            {connect.isPending ? <Loader2 className="animate-spin" /> : null}
            {state.connected ? 'Check and save' : 'Connect'}
          </Button>
          {state.connected ? (
            <Button type="button" variant="ghost" onClick={() => setLeaving(true)}>
              Disconnect
            </Button>
          ) : null}
        </div>
      </form>
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title="Disconnect cliproxy?"
        description="The card leaves the home page and the saved key is deleted. cliproxy itself is not changed."
        confirmLabel="Disconnect"
        danger
        pending={disconnect.isPending}
        onConfirm={() => disconnect.mutate()}
      />
    </>
  )
}
