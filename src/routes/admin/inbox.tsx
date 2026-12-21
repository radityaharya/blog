import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Mail, MailOpen, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { NotifyPanel } from '#/components/admin/notify-panel'
import { ConfirmDialog } from '#/components/admin/confirm-dialog'
import { errorMessage } from '#/components/admin/utils'
import { Button, buttonVariants } from '#/components/ui/button'
import { useToast } from '#/components/ui/toast'
import { adminInboxQuery, adminNotifyQuery, qk } from '#/lib/queries'
import type { FormSubmission } from '#/lib/types'
import { cn, timeAgo } from '#/lib/utils'
import { adminDeleteSubmission, adminMarkSubmission } from '#/server/fns/forms'

export const Route = createFileRoute('/admin/inbox')({
  loader: ({ context: { queryClient } }) =>
    Promise.all([queryClient.ensureQueryData(adminInboxQuery()), queryClient.ensureQueryData(adminNotifyQuery())]),
  head: () => ({ meta: [{ title: 'Inbox · Admin' }] }),
  component: AdminInbox,
})

function AdminInbox() {
  const { data: items } = useSuspenseQuery(adminInboxQuery())
  const queryClient = useQueryClient()
  const toast = useToast()
  const [filter, setFilter] = useState('all')
  const [removing, setRemoving] = useState<FormSubmission | null>(null)

  const refresh = () => queryClient.invalidateQueries({ queryKey: qk.admin })
  const mark = useMutation({
    mutationFn: (v: { id: string; read: boolean }) => adminMarkSubmission({ data: v }),
    onSuccess: refresh,
    onError: (err) => toast.error('Could not update', errorMessage(err)),
  })
  const remove = useMutation({
    mutationFn: (id: string) => adminDeleteSubmission({ data: { id } }),
    onSuccess: () => {
      setRemoving(null)
      return refresh()
    },
    onError: (err) => toast.error('Could not delete', errorMessage(err)),
  })

  const forms = [...new Set(items.map((i) => i.form))]
  const shown = filter === 'all' ? items : items.filter((i) => i.form === filter)
  const unread = items.filter((i) => !i.read).length

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="font-display text-3xl leading-none sm:text-4xl">Inbox</h1>
      <p className="mt-2 max-w-xl text-sm text-text-2">
        Replies from the forms you add to pages with Insert → Form. {unread ? `${unread} unread.` : 'All caught up.'}
      </p>

      <NotifyPanel />

      {forms.length > 1 ? (
        <div className="mt-5 flex flex-wrap gap-1.5" role="group" aria-label="Filter by form">
          {['all', ...forms].map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={cn(
                'cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                filter === f ? 'border-foreground bg-foreground text-background' : 'border-border text-text-2 hover:bg-muted',
              )}
            >
              {f === 'all' ? 'All' : f}
            </button>
          ))}
        </div>
      ) : null}

      {shown.length ? (
        <ul className="mt-6 flex flex-col gap-3">
          {shown.map((s) => (
            <li key={s.id} className={cn('rounded-xl border bg-card p-4', s.read ? 'border-border' : 'border-foreground')}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {s.name || s.email || 'Anonymous'}
                    {!s.read ? <span className="ml-2 rounded-full bg-brand px-1.5 py-0.5 align-middle font-mono text-[10px] text-brand-foreground">New</span> : null}
                  </p>
                  {s.name && s.email ? (
                    <a href={`mailto:${s.email}`} className="text-xs text-text-2 underline-offset-2 hover:underline">
                      {s.email}
                    </a>
                  ) : null}
                </div>
                <p className="font-mono text-xs text-text-3">
                  {s.form}
                  {s.page ? ` · /${s.page}` : ''} · {timeAgo(s.createdAt)}
                </p>
              </div>
              {s.message ? <p className="mt-3 text-sm leading-6 break-words whitespace-pre-wrap">{s.message}</p> : null}
              <div className="mt-3 flex items-center gap-1">
                <Button size="sm" variant="ghost" onClick={() => mark.mutate({ id: s.id, read: !s.read })}>
                  {s.read ? <Mail /> : <MailOpen />}
                  {s.read ? 'Mark unread' : 'Mark read'}
                </Button>
                {s.email ? (
                  <a href={`mailto:${s.email}`} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
                    Reply
                  </a>
                ) : null}
                <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setRemoving(s)}>
                  <Trash2 /> Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-10 rounded-xl border border-dashed border-input px-6 py-12 text-center">
          <p className="font-semibold">Nothing here yet</p>
          <p className="mt-1 text-sm text-text-2">Add a form to a page from the editor's Insert menu and replies land here.</p>
        </div>
      )}

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Delete this message?"
        description="It is removed for good."
        confirmLabel="Delete"
        danger
        pending={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </div>
  )
}
