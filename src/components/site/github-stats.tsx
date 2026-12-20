import { useQuery } from '@tanstack/react-query'
import { githubStatsQuery } from '#/lib/queries'
import type { GithubStats } from '#/lib/types'
import { cn, compact } from '#/lib/utils'

const LEVELS = ['bg-muted', 'bg-brand/30', 'bg-brand/55', 'bg-brand/80', 'bg-brand'] as const

function level(count: number, max: number) {
  if (count <= 0) return 0
  const r = count / max
  return r > 0.75 ? 4 : r > 0.5 ? 3 : r > 0.25 ? 2 : 1
}

/** Last ~53 weeks as columns of 7 days, padded so rows line up with weekdays. */
function Heatmap({ days }: { days: GithubStats['days'] }) {
  const recent = days.slice(-371)
  if (!recent.length) return null
  const max = Math.max(1, ...recent.map((d) => d.count))
  const pad = new Date(`${recent[0]!.date}T00:00:00Z`).getUTCDay()
  return (
    <div
      className="grid auto-cols-[11px] grid-flow-col grid-rows-7 gap-[3px]"
      role="img"
      aria-label={`${recent.reduce((n, d) => n + d.count, 0)} contributions in the last year`}
    >
      {Array.from({ length: pad }, (_, i) => (
        <span key={`p${i}`} />
      ))}
      {recent.map((d) => (
        <span
          key={d.date}
          title={`${d.count} on ${d.date}`}
          className={cn('size-[11px] rounded-[3px]', LEVELS[level(d.count, max)])}
        />
      ))}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="font-display text-3xl leading-none font-bold tracking-[-0.03em] tabular-nums">{compact(value)}</p>
      <p className="mt-2 text-[13px] text-muted-foreground">{label}</p>
    </div>
  )
}

/** Commits, contributions and languages, summed across every connected GitHub account. */
export function GithubStatsSection() {
  const { data } = useQuery(githubStatsQuery())
  if (!data) return null
  const t = data.totals
  return (
    <section aria-labelledby="gh-title" className="mt-24 sm:mt-28">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h2 id="gh-title" className="font-display text-[32px] leading-[1.15] font-bold tracking-[-0.02em]">
          On GitHub
        </h2>
        <p className="font-mono text-xs text-muted-foreground">
          {data.accounts.map((a) => `@${a.login}`).join(' · ')}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Commits this year" value={t.commits} />
        <Stat label="Pull requests" value={t.pullRequests} />
        <Stat label="Public repos" value={t.repos} />
        <Stat label="Stars earned" value={t.stars} />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="overflow-x-auto pb-1">
            <Heatmap days={data.days} />
          </div>
          <p className="mt-3 text-[13px] text-muted-foreground">
            {compact(t.contributions)} contributions in the last year
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-[13px] font-medium">Languages</p>
          <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
            {data.languages.map((l) => (
              <span key={l.name} style={{ width: `${l.share * 100}%`, background: l.color ?? 'var(--input)' }} />
            ))}
          </div>
          <ul className="mt-4 space-y-1.5">
            {data.languages.slice(0, 5).map((l) => (
              <li key={l.name} className="flex items-center gap-2 text-[13px]">
                <span className="size-2 shrink-0 rounded-full" style={{ background: l.color ?? 'var(--input)' }} />
                <span className="flex-1 truncate">{l.name}</span>
                <span className="font-mono text-xs text-muted-foreground">{Math.round(l.share * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
