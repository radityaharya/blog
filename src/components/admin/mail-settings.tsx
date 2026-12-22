import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Settings2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '#/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter, dialogFormClass } from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { useToast } from '#/components/ui/toast'
import { MAIL_IDENTITIES } from '#/lib/mail'
import { adminMailSettingsQuery, qk } from '#/lib/queries'
import { adminSaveMailSettings } from '#/server/fns/mail'
import { FormField, labelClass } from './kit'
import { errorMessage } from './utils'

/** The button that opens the mailbox settings: where a copy of every new message is forwarded. */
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
      <Button size="icon" aria-label="Mailbox settings" title="Mailbox settings" className="size-9 touch:size-11" onClick={() => setOpen(true)}>
        <Settings2 />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="md" title="Mailbox settings" description="Mail to these addresses is stored here. You can also have a copy sent to your usual inbox.">
          <form
            className={dialogFormClass}
            onSubmit={(e) => {
              e.preventDefault()
              save.mutate()
            }}
          >
            <DialogBody>
            <div>
              <p className={labelClass}>Your addresses</p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {MAIL_IDENTITIES.map((a) => (
                  <li key={a} className="rounded-full border border-border bg-panel px-2.5 py-1 font-mono text-xs [overflow-wrap:anywhere]">
                    {a}
                  </li>
                ))}
              </ul>
            </div>
            <FormField
              label="Also forward new mail to"
              htmlFor="mail-forward"
              optional
              hint="Verify the address first in Cloudflare, under Email Routing, Destination addresses."
            >
              <Input
                id="mail-forward"
                type="email"
                value={forwardTo}
                onChange={(e) => setForwardTo(e.target.value)}
                placeholder="you@example.com"
              />
            </FormField>
            </DialogBody>
            <DialogFooter>
              <Button type="button" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={save.isPending || !data || forwardTo.trim() === data.forwardTo}>
                {save.isPending ? <Loader2 className="animate-spin" /> : null}
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
