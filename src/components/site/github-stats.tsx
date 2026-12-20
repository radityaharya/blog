import type { GithubStats } from '#/lib/types'
import { cn, compact } from '#/lib/utils'
import { SubHead } from './layout'

const LEVELS = ['bg-muted', 'bg-brand/35', 'bg-brand/60', 'bg-brand/85', 'bg-brand'] as const
const LANG_FILLS = ['var(--foreground)', 'var(--brand)', 'var(--peach)', 'var(--aqua)', 'var(--lilac)', 'var(--input)']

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
      className="grid grid-flow-col grid-rows-7 gap-[3px]"
      style={{ gridTemplateColumns: `repeat(${Math.ceil((pad + recent.length) / 7)}, minmax(0, 1fr))` }}
      role="img"
      aria-label={`${recent.reduce((n, d) => n + d.count, 0)} contributions in the last year`}
    >
      {Array.from({ length: pad }, (_, i) => (
        <span key={`p${i}`} />
      ))}
      {recent.map((d, i) => {
        const lv = level(d.count, max)
        return (
          <span
            key={d.date}
            title={`${d.count} on ${d.date}`}
            className={cn('cell sq aspect-square rounded-[3px]', lv > 0 && 'lit', LEVELS[lv])}
            style={{ '--c': Math.floor((pad + i) / 7), '--r': (pad + i) % 7 } as React.CSSProperties}
          />
        )
      })}
    </div>
  )
}

function Stat({ label, value, brand }: { label: string; value: number; brand?: boolean }) {
  return (
    <div className={cn('rounded-2xl border p-5', brand ? 'border-transparent bg-brand text-brand-foreground' : 'border-border bg-card')}>
      <div className="font-display text-[clamp(2.5rem,2rem+1.6vw,3.5rem)] leading-none font-bold tracking-[-0.02em] tabular-nums">
        {compact(value)}
      </div>
      <p className={cn('mt-2 text-[15px]', brand ? 'text-[#2e3a10]' : 'text-muted-foreground')}>{label}</p>
    </div>
  )
}

/** Commits, contributions and languages, summed across every connected GitHub account. */
export function GithubStatsBlock({ data }: { data: GithubStats }) {
  const t = data.totals
  return (
    <div>
      <SubHead title="On GitHub">
        <p className="font-mono text-[13px] text-muted-foreground">{data.accounts.map((a) => `@${a.login}`).join(' · ')}</p>
      </SubHead>

      <div className="reveal-stagger grid grid-cols-2 gap-5 lg:grid-cols-4">
        <Stat label="Commits this year" value={t.commits} />
        <Stat label="Pull requests" value={t.pullRequests} />
        <Stat label="Public repos" value={t.repos} />
        <Stat label="Stars earned" value={t.stars} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="reveal-cells">
            <Heatmap days={data.days} />
          </div>
          <p className="mt-4 text-[15px] text-muted-foreground">{compact(t.contributions)} contributions in the last year</p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-sm font-semibold">Languages</p>
          <div className="reveal-cells mt-4 flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
            {data.languages.slice(0, 6).map((l, i) => (
              <span
                key={l.name}
                className="cell"
                style={{ width: `${l.share * 100}%`, background: LANG_FILLS[i], '--c': i * 4, '--r': 0 } as React.CSSProperties}
              />
            ))}
          </div>
          <ul className="mt-5 space-y-2">
            {data.languages.slice(0, 6).map((l, i) => (
              <li key={l.name} className="flex items-center gap-2.5 text-sm">
                <span className="size-2.5 shrink-0 rounded-full border border-border" style={{ background: LANG_FILLS[i] }} />
                <span className="flex-1 truncate">{l.name}</span>
                <span className="font-mono text-[13px] text-muted-foreground">{Math.round(l.share * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
