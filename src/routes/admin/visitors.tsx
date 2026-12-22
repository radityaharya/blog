import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Trash2, Users } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '#/components/admin/confirm-dialog'
import { AdminPage, Ago, EmptyState, FilterChips, PageHeader, Section } from '#/components/admin/kit'
import { errorMessage } from '#/components/admin/utils'
import { VisitsChart } from '#/components/admin/visits-chart'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Switch } from '#/components/ui/switch'
import { useToast } from '#/components/ui/toast'
import { adminVisitsQuery, qk, settingsQuery } from '#/lib/queries'
import type { VisitCount, VisitRow } from '#/lib/types'
import { cn } from '#/lib/utils'
import { adminClearVisits } from '#/server/fns/visits'

export const Route = createFileRoute('/admin/visitors')({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(adminVisitsQuery(7, false)),
  head: () => ({ meta: [{ title: 'Visitors · Admin' }] }),
  component: AdminVisitors,
})

const RANGES = [1, 7, 30, 90]
const PREVIEW = 20

const flag = (code: string | null) =>
  code && /^[A-Za-z]{2}$/.test(code)
    ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65))
    : ''

const regions = new Intl.DisplayNames(['en'], { type: 'region' })
const countryName = (code: string) => {
  try {
    return regions.of(code.toUpperCase()) ?? code
  } catch {
    return code
  }
}

function place(v: VisitRow) {
  return [v.city, v.region && v.region !== v.city ? v.region : null, v.country].filter(Boolean).join(', ') || 'Unknown'
}

function Top({ title, rows, render }: { title: string; rows: VisitCount[]; render?: (label: string) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.n))
  return (
    <Section title={title}>
      {rows.length ? (
        <ul className="-mx-2 flex flex-col gap-1">
          {rows.map((r) => (
            <li key={r.label} className="relative flex min-h-8 items-center justify-between gap-3 overflow-hidden rounded-sm px-2 text-sm">
              <span aria-hidden className="absolute inset-y-0 left-0 rounded-sm bg-muted" style={{ width: `${(r.n / max) * 100}%` }} />
              <span className="relative min-w-0 truncate" title={render ? render(r.label!) : (r.label ?? undefined)}>
                {render ? render(r.label!) : r.label}
              </span>
              <span className="relative font-mono text-xs text-muted-foreground">{r.n.toLocaleString('en')}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing in this range.</p>
      )}
    </Section>
  )
}

/** One view. Stacks into two short lines on phones and spreads into columns on wide screens. */
function Visit({ v }: { v: VisitRow }) {
  const device = [v.browser, v.os, v.device].filter(Boolean).join(' · ')
  return (
    <li className="grid gap-x-4 gap-y-1 border-t border-border px-4 py-3 text-sm sm:px-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_5.5rem] lg:items-start">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium" title={v.path}>
            {v.path}
            {v.bot ? <Badge className="ml-2 align-middle">Bot</Badge> : null}
          </p>
          {v.host !== 'radityaharya.com' || v.referrer ? (
            <p className="truncate text-[13px] text-muted-foreground">
              {[v.host !== 'radityaharya.com' ? v.host : null, v.referrer ? `from ${v.referrer}` : null].filter(Boolean).join(' · ')}
            </p>
          ) : null}
        </div>
        <Ago ms={v.at} className="shrink-0 text-[13px] text-muted-foreground lg:hidden" />
      </div>
      <div className="min-w-0 text-[13px] lg:text-sm">
        <p className="truncate">
          {flag(v.country)} {place(v)}
          {v.lat != null && v.lon != null ? (
            <a
              href={`https://www.openstreetmap.org/?mlat=${v.lat}&mlon=${v.lon}#map=9/${v.lat}/${v.lon}`}
              target="_blank"
              rel="noreferrer"
              aria-label={`Map of ${place(v)}`}
              className="tap ml-1.5 text-[13px] text-muted-foreground underline underline-offset-2 hover:text-foreground touch:min-w-11"
            >
              Map
            </a>
          ) : null}
        </p>
        {v.tz ? <p className="truncate text-[13px] text-muted-foreground max-lg:hidden">{v.tz}</p> : null}
      </div>
      <div className="min-w-0 text-[13px] text-muted-foreground">
        <p className="truncate">
          <span className="font-mono text-xs text-foreground">{v.ip ?? 'No IP'}</span>
          {v.org ? <span title={v.asn ? `AS${v.asn}` : undefined}> · {v.org}</span> : null}
        </p>
        <p className="truncate">{device || 'Unknown device'}</p>
      </div>
      <Ago ms={v.at} className="text-right text-[13px] text-muted-foreground max-lg:hidden" />
    </li>
  )
}

function AdminVisitors() {
  const [days, setDays] = useState(7)
  const [bots, setBots] = useState(false)
  const { data: first } = useSuspenseQuery(adminVisitsQuery(7, false))
  const { data = first, isFetching } = useQuery({ ...adminVisitsQuery(days, bots), placeholderData: (prev) => prev })
  const { data: settings } = useQuery(settingsQuery())
  const queryClient = useQueryClient()
  const toast = useToast()
  const [clearing, setClearing] = useState(false)
  const [all, setAll] = useState(false)

  const clear = useMutation({
    mutationFn: () => adminClearVisits(),
    onSuccess: ({ deleted }) => {
      setClearing(false)
      toast.success('Visits deleted', `${deleted} rows removed.`)
      return queryClient.invalidateQueries({ queryKey: qk.admin })
    },
    onError: (err) => toast.error('Could not delete', errorMessage(err)),
  })

  const stats = [
    { label: 'Page views', value: data.views },
    { label: 'Visitors', value: data.visitors },
    { label: 'Here now', value: data.live },
  ]

  return (
    <AdminPage>
      <PageHeader title="Visitors" description="Who opened the site, from where. Your own visits and Do Not Track browsers are left out, and rows are deleted after 90 days." />

      {settings && !settings.trackingEnabled ? (
        <p className="mt-5 rounded-lg bg-warning-soft px-4 py-3 text-sm text-warning">
          Tracking is off, so nothing new is recorded. Turn it on in{' '}
          <Link to="/admin/settings" hash="features" search={{ connected: undefined, connect_error: undefined }} className="tap font-medium underline underline-offset-2">
            Settings
          </Link>
          .
        </p>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <FilterChips label="Time range" value={days} onChange={setDays} options={RANGES.map((d) => ({ value: d, label: d === 1 ? '24 hours' : `${d} days` }))} />
        <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-[13px] text-muted-foreground touch:min-h-11">
          <Switch checked={bots} onCheckedChange={setBots} />
          Include bots
        </label>
      </div>

      <div className={cn('mt-3 flex flex-col gap-4 transition-opacity lg:gap-5', isFetching && 'opacity-60')} aria-busy={isFetching}>
        <Section>
          <dl className="grid grid-cols-3 gap-3">
            {stats.map((s) => (
              <div key={s.label} className="flex min-w-0 flex-col-reverse justify-end">
                <dt className="text-[13px] text-muted-foreground">{s.label}</dt>
                <dd className="type-title">{s.value.toLocaleString('en')}</dd>
              </div>
            ))}
          </dl>
          <VisitsChart series={data.series} className="mt-2" />
        </Section>

        <div className="grid gap-4 md:grid-cols-2 lg:gap-5">
          <Top title="Pages" rows={data.paths} />
          <Top title="Referrers" rows={data.referrers} />
          <Top title="Places" rows={data.cities} />
          <Top title="Countries" rows={data.countries} render={(c) => `${flag(c)} ${countryName(c)}`.trim()} />
          <Top title="Browsers" rows={data.browsers} />
          <Top title="Devices" rows={data.devices} />
        </div>

        <Section title="Latest views" id="latest" description={data.recent.length === 100 ? 'The 100 most recent' : undefined} flush>
          {data.recent.length ? (
            <>
              <ul>
                {(all ? data.recent : data.recent.slice(0, PREVIEW)).map((v) => (
                  <Visit key={v.id} v={v} />
                ))}
              </ul>
              {!all && data.recent.length > PREVIEW ? (
                <div className="border-t border-border p-3">
                  <Button variant="ghost" className="w-full" onClick={() => setAll(true)}>
                    Show all {data.recent.length}
                  </Button>
                </div>
              ) : null}
            </>
          ) : (
            <EmptyState icon={Users} title="No views in this range" className="border-t border-border">
              Try a longer range.
            </EmptyState>
          )}
        </Section>

        <Section title="Delete visit data" id="delete" description="Removes every recorded page view, with its IP and place.">
          <div>
            <Button className="text-destructive-text" onClick={() => setClearing(true)}>
              <Trash2 /> Delete all visits
            </Button>
          </div>
        </Section>
      </div>

      <ConfirmDialog
        open={clearing}
        onOpenChange={setClearing}
        title="Delete all visit data?"
        description="Every recorded page view is removed for good."
        confirmLabel="Delete"
        danger
        pending={clear.isPending}
        onConfirm={() => clear.mutate()}
      />
    </AdminPage>
  )
}
