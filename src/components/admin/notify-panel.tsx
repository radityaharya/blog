import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Loader2, Send, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { useToast } from '#/components/ui/toast'
import { adminNotifyQuery, qk } from '#/lib/queries'
import { adminSaveNotify, adminSendTestEmail } from '#/server/fns/forms'
import { hintClass, labelClass, SaveStatus, Section, ToggleRow } from './kit'
import { errorMessage } from './utils'

const valid = (v: string) => v.length <= 200 && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(v)

/** Who gets an email when someone sends a form. Sent from contact@mail.radityaharya.com, with Reply-To set to the visitor. */
export function NotifyPanel() {
  const { data } = useSuspenseQuery(adminNotifyQuery())
  const queryClient = useQueryClient()
  const toast = useToast()
  const [enabled, setEnabled] = useState(data.enabled)
  const [to, setTo] = useState(data.to)
  const [draft, setDraft] = useState('')

  const dirty = enabled !== data.enabled || to.join() !== data.to.join()

  const save = useMutation({
    mutationFn: (v: { enabled: boolean; to: string[] }) => adminSaveNotify({ data: v }),
    onSuccess: (saved) => {
      setTo(saved.to)
      setEnabled(saved.enabled)
      toast.success('Notifications saved')
      return queryClient.invalidateQueries({ queryKey: qk.admin })
    },
    onError: (err) => toast.error('Could not save', errorMessage(err)),
  })
  const test = useMutation({
    mutationFn: () => adminSendTestEmail(),
    onSuccess: (r) => toast.success('Test sent', r.sent.join(', ')),
    onError: (err) => toast.error('Could not send', errorMessage(err)),
  })

  function add() {
    const items = draft
      .split(/[\s,;]+/)
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean)
    const bad = items.find((v) => !valid(v))
    if (bad) return toast.error('Not a valid email', bad)
    setTo((prev) => [...new Set([...prev, ...items])].slice(0, 10))
    setDraft('')
  }

  return (
    <Section title="Email notifications" id="notify" as="aside">
      <ToggleRow
        id="notify-enabled"
        title="Email me new replies"
        description="Replies are always kept here. This also sends each one to your inbox."
        checked={enabled}
        onCheckedChange={setEnabled}
      />
      {enabled ? (
        <div className="flex flex-col gap-2">
          <p className={labelClass} id="notify-to">
            Send to
          </p>
          {to.length ? (
            <ul className="flex flex-col gap-1" aria-labelledby="notify-to">
              {to.map((e) => (
                <li key={e} className="flex min-w-0 items-center justify-between gap-2 rounded-md bg-muted pl-3 text-sm">
                  <span className="truncate" title={e}>
                    {e}
                  </span>
                  <Button variant="ghost" size="icon" aria-label={`Remove ${e}`} onClick={() => setTo((prev) => prev.filter((x) => x !== e))}>
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={hintClass}>No address added, so replies go to the contact email in Settings.</p>
          )}
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              add()
            }}
          >
            <Input
              aria-label="Add an email address"
              inputMode="email"
              autoComplete="off"
              className="h-9 min-w-0 flex-1"
              placeholder="you@example.com"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <Button type="submit" disabled={!draft.trim()}>
              Add
            </Button>
          </form>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <Button variant="ink" disabled={!dirty || save.isPending} onClick={() => save.mutate({ enabled, to })}>
          {save.isPending ? <Loader2 className="animate-spin" /> : null} Save
        </Button>
        <Button disabled={dirty || test.isPending || !enabled} onClick={() => test.mutate()}>
          {test.isPending ? <Loader2 className="animate-spin" /> : <Send />} Send a test
        </Button>
        <SaveStatus state={save.isPending ? 'saving' : dirty ? 'dirty' : 'saved'} className="ml-auto" />
      </div>
    </Section>
  )
}
