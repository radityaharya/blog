import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Loader2, Plus, Save, Send, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Switch } from '#/components/ui/switch'
import { useToast } from '#/components/ui/toast'
import { adminNotifyQuery, qk } from '#/lib/queries'
import { adminSaveNotify, adminSendTestEmail } from '#/server/fns/forms'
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
      toast.success('Saved')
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
    <section className="mt-6 overflow-hidden rounded-xl border border-border bg-card">
      <header className="flex items-start justify-between gap-4 border-b border-border px-4 py-3">
        <div>
          <h2 className="text-base leading-tight font-semibold">Email me new replies</h2>
          <p className="mt-1 text-xs text-muted-foreground">Replies are always saved here. This also sends each one to your inbox.</p>
        </div>
        <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Email new replies" />
      </header>
      <div className={enabled ? 'p-4' : 'pointer-events-none p-4 opacity-50'}>
        {to.length ? (
          <ul className="mb-3 flex flex-wrap gap-1.5">
            {to.map((e) => (
              <li key={e} className="flex items-center gap-1 rounded-full border border-border py-1 pr-1 pl-3 text-sm">
                {e}
                <button
                  type="button"
                  aria-label={`Remove ${e}`}
                  className="grid size-5 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() => setTo((prev) => prev.filter((x) => x !== e))}
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-3 text-xs text-muted-foreground">No recipients set: replies go to the contact email under Settings.</p>
        )}
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            add()
          }}
        >
          <Input
            aria-label="Recipient email"
            inputMode="email"
            autoComplete="off"
            className="min-w-0 flex-1 basis-64"
            placeholder="you@example.com, team@example.com"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button type="submit" disabled={!draft.trim()}>
            <Plus /> Add
          </Button>
        </form>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button type="button" variant="primary" disabled={!dirty || save.isPending} onClick={() => save.mutate({ enabled, to })}>
            {save.isPending ? <Loader2 className="animate-spin" /> : <Save />} Save
          </Button>
          <Button type="button" disabled={dirty || test.isPending || !enabled} onClick={() => test.mutate()}>
            {test.isPending ? <Loader2 className="animate-spin" /> : <Send />} Send test
          </Button>
          {dirty ? <span className="text-xs text-muted-foreground">Save before sending a test.</span> : null}
        </div>
      </div>
    </section>
  )
}
