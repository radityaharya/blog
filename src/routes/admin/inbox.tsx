import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { CircleCheck, Mail, MailOpen, MessageSquare, Reply, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { NotifyPanel } from '#/components/admin/notify-panel'
import { AdminPage, Ago, EmptyState, FilterChips, PageHeader, Section } from '#/components/admin/kit'
import { ConfirmDialog } from '#/components/admin/confirm-dialog'
import { errorMessage } from '#/components/admin/utils'
import { Badge } from '#/components/ui/badge'
import { Button, buttonVariants } from '#/components/ui/button'
import { useToast } from '#/components/ui/toast'
import { adminInboxQuery, adminNotifyQuery, qk } from '#/lib/queries'
import type { FormSubmission } from '#/lib/types'
import { cn } from '#/lib/utils'
import { adminDeleteSubmission, adminMarkSubmission } from '#/server/fns/forms'

export const Route = createFileRoute('/admin/inbox')({
  loader: ({ context: { queryClient } }) =>
    Promise.all([queryClient.ensureQueryData(adminInboxQuery()), queryClient.ensureQueryData(adminNotifyQuery())]),
  head: () => ({ meta: [{ title: 'Form replies · Admin' }] }),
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
      toast.success('Reply deleted')
      return refresh()
    },
    onError: (err) => toast.error('Could not delete', errorMessage(err)),
  })

  const forms = [...new Set(items.map((i) => i.form))]
  const unread = items.filter((i) => !i.read).length
  const shown = items.filter((i) => filter === 'all' || (filter === 'new' ? !i.read : i.form === filter.slice(5)))

  return (
    <AdminPage>
      <PageHeader title="Form replies" description="Messages sent with the forms on your pages." />

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:gap-5">
        <div className="min-w-0">
          {items.length ? (
            <FilterChips
              label="Filter replies"
              value={filter}
              onChange={setFilter}
              className="mb-3"
              options={[
                { value: 'all', label: 'All', count: items.length },
                { value: 'new', label: 'New', count: unread },
                ...(forms.length > 1 ? forms.map((f) => ({ value: `form:${f}`, label: f, count: items.filter((i) => i.form === f).length })) : []),
              ]}
            />
          ) : null}
          <Section flush>
            {shown.length ? (
              <ul className="divide-y divide-border">
                {shown.map((s) => (
                  <li key={s.id} className="px-4 py-4 sm:px-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className={cn('flex min-w-0 items-center gap-2 text-sm', s.read ? 'font-medium' : 'font-semibold')}>
                          <span className="truncate">{s.name || s.email || 'Anonymous'}</span>
                          {!s.read ? <Badge tone="accent">New</Badge> : null}
                        </p>
                        <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
                          {[s.name ? s.email : null, `${s.form} form`, s.page ? `/${s.page}` : null].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <Ago ms={s.createdAt} className="shrink-0 text-[13px] text-muted-foreground" />
                    </div>
                    {s.message ? <p className="mt-3 max-w-[68ch] text-sm leading-6 break-words whitespace-pre-wrap">{s.message}</p> : null}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {s.email ? (
                        <a href={`mailto:${s.email}`} className={buttonVariants()}>
                          <Reply /> Reply
                        </a>
                      ) : null}
                      <Button
                        variant="ghost"
                        disabled={mark.isPending && mark.variables?.id === s.id}
                        onClick={() => mark.mutate({ id: s.id, read: !s.read })}
                      >
                        {s.read ? <Mail /> : <MailOpen />}
                        {s.read ? 'Mark unread' : 'Mark read'}
                      </Button>
                      <Button variant="ghost" size="icon" className="ml-auto" aria-label={`Delete the message from ${s.name || s.email || 'anonymous'}`} title="Delete" onClick={() => setRemoving(s)}>
                        <Trash2 />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : items.length ? (
              <EmptyState icon={CircleCheck} title={filter === 'new' ? 'No new replies' : 'No replies here'} action={<Button onClick={() => setFilter('all')}>Show all</Button>} />
            ) : (
              <EmptyState icon={MessageSquare} title="No replies yet">
                Add a form to a page with Insert, then Form. What people send lands here.
              </EmptyState>
            )}
          </Section>
        </div>
        <NotifyPanel />
      </div>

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
    </AdminPage>
  )
}
