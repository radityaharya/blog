import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Settings2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '#/components/ui/button'
import { Dialog, DialogContent } from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { useToast } from '#/components/ui/toast'
import { MAIL_IDENTITIES } from '#/lib/mail'
import { adminMailSettingsQuery, qk } from '#/lib/queries'
import { adminSaveMailSettings } from '#/server/fns/mail'
import { errorMessage } from './utils'

/** Sidebar button that opens the mailbox settings: where a copy of every new message is forwarded. */
export function MailSettingsCard() {
  const [open, setOpen] = useState(false)
  const { data } = useQuery(adminMailSettingsQuery())
  const toast = useToast()
  const queryClient = useQueryClient()
  const [forwardTo, setForwardTo] = useState('')
  useEffect(() => setForwardTo(data?.forwardTo ?? ''), [data, open])

  const save = useMutation({
    mutationFn: () => adminSaveMailSettings({ data: { forwardTo } }),
    onSuccess: async () => {
      toast.success('Saved', forwardTo ? `New mail is also forwarded to ${forwardTo}.` : 'Forwarding is off.')
      setOpen(false)
      await queryClient.invalidateQueries({ queryKey: [...qk.admin, 'mail', 'settings'] })
    },
    onError: (err) => toast.error('Could not save', errorMessage(err)),
  })

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-sm text-text-2 transition-colors hover:bg-muted"
      >
        <Settings2 className="size-4" strokeWidth={1.75} />
        Mailbox settings
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="md" title="Mailbox settings" description="Mail to these addresses is stored here. You can also have a copy sent to your usual inbox.">
          <form
            className="flex flex-col gap-4 p-5 pt-2"
            onSubmit={(e) => {
              e.preventDefault()
              save.mutate()
            }}
          >
            <div>
              <p className="text-xs font-semibold text-text-2">Your addresses</p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {MAIL_IDENTITIES.map((a) => (
                  <li key={a} className="rounded-full border border-border bg-panel px-2.5 py-1 font-mono text-xs">
                    {a}
                  </li>
                ))}
              </ul>
            </div>
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-text-2">
              Also forward new mail to
              <Input
                type="email"
                value={forwardTo}
                onChange={(e) => setForwardTo(e.target.value)}
                placeholder="you@gmail.com (leave empty to keep mail only here)"
                className="font-normal"
              />
              <span className="font-normal text-text-3">The address has to be verified under Cloudflare → Email Routing → Destination addresses.</span>
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="ink" disabled={save.isPending}>
                <Check /> Save
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
