import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { KeyRound, Loader2, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '#/components/ui/button'
import { useToast } from '#/components/ui/toast'
import { authClient } from '#/lib/auth-client'
import { adminPasskeysQuery, authQuery } from '#/lib/queries'
import { logout } from '#/server/auth'
import { adminDeletePasskey } from '#/server/fns/passkeys'
import { ConfirmDialog } from './confirm-dialog'
import { hintClass, LocalTime, Section, useHydrated } from './kit'
import { errorMessage } from './utils'

/** Add and remove the passkeys that can sign in to the admin. */
export function PasskeysPanel() {
  const { data, error } = useQuery(adminPasskeysQuery())
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const hydrated = useHydrated()
  const supported = !hydrated || 'PublicKeyCredential' in window
  const [stale, setStale] = useState(false)
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null)

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: adminPasskeysQuery().queryKey })
    void queryClient.invalidateQueries({ queryKey: authQuery().queryKey })
  }

  const add = useMutation({
    mutationFn: () => authClient.passkey.addPasskey(),
    onSuccess: ({ error: failed }) => {
      if (!failed) {
        toast.success('Passkey added', 'You can sign in with it from now on.')
        refresh()
        return
      }
      const code = 'code' in failed ? failed.code : undefined
      if (code === 'SESSION_NOT_FRESH') setStale(true)
      else if (code !== 'ERROR_CEREMONY_ABORTED') toast.error('Passkey not added', failed.message)
    },
    onError: (e) => toast.error('Passkey not added', errorMessage(e)),
  })

  const signInAgain = useMutation({
    mutationFn: () => logout(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: authQuery().queryKey })
      void navigate({ to: '/admin/login', search: { redirect: '/admin/settings' } })
    },
    onError: (e) => toast.error('Could not sign out', errorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: (id: string) => adminDeletePasskey({ data: { id } }),
    onSuccess: () => {
      toast.success('Passkey removed')
      setRemoving(null)
      refresh()
    },
    onError: (e) => toast.error('Could not remove it', errorMessage(e)),
  })

  return (
    <Section
      id="passkeys"
      title="Passkeys"
      description="Sign in with your fingerprint, face or device PIN. Your password keeps working."
      flush
      action={
        <Button type="button" size="sm" disabled={!supported || add.isPending} onClick={() => add.mutate()}>
          {add.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
          Add passkey
        </Button>
      }
    >
      <div className="border-t border-border px-4 py-2 sm:px-5">
        {stale ? (
          <div role="alert" className="my-2 flex flex-wrap items-center justify-between gap-3 rounded-md bg-warning-soft px-3 py-2 text-[13px]">
            You signed in more than a day ago. Sign in again to add a passkey.
            <Button type="button" size="sm" disabled={signInAgain.isPending} onClick={() => signInAgain.mutate()}>
              Sign in again
            </Button>
          </div>
        ) : null}
        {data?.length ? (
          <ul className="divide-y divide-border">
            {data.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2.5">
                <KeyRound className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.name}</p>
                  {p.createdAt ? (
                    <p className={hintClass}>
                      Added <LocalTime ms={p.createdAt} format={{ dateStyle: 'medium' }} />
                    </p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground"
                  aria-label={`Remove ${p.name}`}
                  title="Remove"
                  onClick={() => setRemoving(p)}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-4 text-sm text-muted-foreground" role="status">
            {error ? `Could not load your passkeys. ${errorMessage(error)}` : !data ? 'Loading passkeys…' : supported ? 'No passkeys yet.' : 'Passkeys need HTTPS and a browser that supports them.'}
          </p>
        )}
      </div>
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove this passkey?"
        description={`${removing?.name ?? 'It'} will no longer sign you in. Delete it from your device or password manager too.`}
        confirmLabel="Remove"
        danger
        pending={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </Section>
  )
}
