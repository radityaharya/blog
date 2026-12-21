import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '#/components/admin/confirm-dialog'
import { errorMessage } from '#/components/admin/utils'
import { Button } from '#/components/ui/button'
import { Switch } from '#/components/ui/switch'
import { useToast } from '#/components/ui/toast'
import { adminVisitsQuery, qk, settingsQuery } from '#/lib/queries'
import type { VisitCount, VisitRow } from '#/lib/types'
import { cn, timeAgo } from '#/lib/utils'
import { adminClearVisits } from '#/server/fns/visits'

export const Route = createFileRoute('/admin/visitors')({
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(adminVisitsQuery(7, false)),
  head: () => ({ meta: [{ title: 'Visitors · Admin' }] }),
  component: AdminVisitors,
})

const RANGES = [1, 7, 30, 90]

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

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="font-mono text-[11px] tracking-wide text-text-3 uppercase">{label}</p>
      <p className="mt-1 font-display text-3xl leading-none">{value}</p>
    </div>
  )
}

function Top({ title, rows, render }: { title: string; rows: VisitCount[]; render?: (label: string) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.n))
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      {rows.length ? (
        <ul className="mt-3 flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.label} className="relative flex items-center justify-between gap-3 overflow-hidden rounded-md px-2 py-1 text-sm">
              <span aria-hidden className="absolute inset-y-0 left-0 rounded-md bg-muted" style={{ width: `${(r.n / max) * 100}%` }} />
              <span className="relative min-w-0 truncate">{render ? render(r.label!) : r.label}</span>
              <span className="relative font-mono text-xs text-text-2">{r.n}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-text-3">No data yet.</p>
      )}
    </section>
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

  const clear = useMutation({
    mutationFn: () => adminClearVisits(),
    onSuccess: ({ deleted }) => {
      setClearing(false)
      toast.success('Visits deleted', `${deleted} rows removed.`)
      return queryClient.invalidateQueries({ queryKey: qk.admin })
    },
    onError: (err) => toast.error('Could not delete', errorMessage(err)),
  })

  const peak = Math.max(1, ...data.series.map((d) => d.n))

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="font-display text-3xl leading-none sm:text-4xl">Visitors</h1>
      <p className="mt-2 max-w-xl text-sm text-text-2">
        Page views with the IP and place Cloudflare reports. Your own signed-in visits and Do Not Track browsers are left out. Rows are
        deleted after 90 days.
      </p>

      {settings && !settings.trackingEnabled ? (
        <p className="mt-4 rounded-lg border border-border bg-panel px-4 py-3 text-sm text-text-2">
          Tracking is off, so nothing new is recorded. Turn it on in{' '}
          <Link to="/admin/settings" search={{ connected: undefined, connect_error: undefined }} className="font-medium text-foreground underline underline-offset-2">
            Settings
          </Link>
          .
        </p>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="flex gap-1.5" role="group" aria-label="Time range">
          {RANGES.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={days === d}
              onClick={() => setDays(d)}
              className={cn(
                'cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                days === d ? 'border-foreground bg-foreground text-background' : 'border-border text-text-2 hover:bg-muted',
              )}
            >
              {d === 1 ? '24 hours' : `${d} days`}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-text-2">
          <Switch checked={bots} onCheckedChange={setBots} aria-label="Include bots" />
          Include bots
        </label>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setClearing(true)}>
          <Trash2 /> Delete all
        </Button>
      </div>

      <div className={cn('mt-5 grid grid-cols-2 gap-3 transition-opacity sm:grid-cols-3', isFetching && 'opacity-60')}>
        <Stat label="Page views" value={data.views} />
        <Stat label="Unique IPs" value={data.visitors} />
        <Stat label="Here now" value={data.live} />
      </div>

      <section className="mt-3 rounded-xl border border-border bg-card p-4">
        <h2 className="text-sm font-semibold">Views per day</h2>
        <div className="mt-4 flex h-28 items-end gap-[3px]" role="img" aria-label={`Views per day, peak ${peak}`}>
          {data.series.map((d) => (
            <div
              key={d.day}
              title={`${new Date(d.day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${d.n}`}
              className="flex-1 rounded-t-sm bg-foreground/80"
              style={{ height: `${Math.max(d.n ? 4 : 1, (d.n / peak) * 100)}%`, opacity: d.n ? 1 : 0.2 }}
            />
          ))}
        </div>
      </section>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Top title="Pages" rows={data.paths} />
        <Top title="Places" rows={data.cities} />
        <Top title="Countries" rows={data.countries} render={(c) => `${flag(c)} ${countryName(c)}`.trim()} />
        <Top title="Referrers" rows={data.referrers} />
        <Top title="Browsers" rows={data.browsers} />
        <Top title="Devices" rows={data.devices} />
      </div>

      <section className="mt-3 overflow-hidden rounded-xl border border-border bg-card">
        <h2 className="border-b border-border px-4 py-3 text-sm font-semibold">Latest views</h2>
        {data.recent.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="font-mono text-[11px] tracking-wide text-text-3 uppercase">
                <tr>
                  <th className="px-4 py-2 font-normal">When</th>
                  <th className="px-2 py-2 font-normal">Page</th>
                  <th className="px-2 py-2 font-normal">IP</th>
                  <th className="px-2 py-2 font-normal">Place</th>
                  <th className="px-2 py-2 font-normal">Network</th>
                  <th className="px-4 py-2 font-normal">Device</th>
                </tr>
              </thead>
              <tbody>
                {data.recent.map((v) => (
                  <tr key={v.id} className="border-t border-border align-top">
                    <td className="px-4 py-2 whitespace-nowrap text-text-2" title={new Date(v.at).toLocaleString()}>
                      {timeAgo(v.at)}
                    </td>
                    <td className="max-w-48 truncate px-2 py-2">
                      {v.path}
                      {v.host !== 'radityaharya.com' ? <span className="block text-xs text-text-3">{v.host}</span> : null}
                    </td>
                    <td className="px-2 py-2 font-mono text-xs">{v.ip ?? '—'}</td>
                    <td className="px-2 py-2">
                      {flag(v.country)} {place(v)}
                      {v.lat != null && v.lon != null ? (
                        <a
                          href={`https://www.openstreetmap.org/?mlat=${v.lat}&mlon=${v.lon}#map=9/${v.lat}/${v.lon}`}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-1 text-xs text-text-3 underline underline-offset-2 hover:text-foreground"
                        >
                          map
                        </a>
                      ) : null}
                      {v.tz ? <span className="block text-xs text-text-3">{v.tz}</span> : null}
                    </td>
                    <td className="max-w-44 truncate px-2 py-2 text-text-2" title={v.org ?? ''}>
                      {v.org ?? '—'}
                      {v.asn ? <span className="block font-mono text-xs text-text-3">AS{v.asn}</span> : null}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-text-2">
                      {[v.browser, v.os, v.device].filter(Boolean).join(' · ')}
                      {v.bot ? <span className="ml-2 rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px]">bot</span> : null}
                      {v.referrer ? <span className="block text-xs text-text-3">from {v.referrer}</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-4 py-10 text-center text-sm text-text-3">Nothing recorded in this range.</p>
        )}
      </section>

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
    </div>
  )
}
