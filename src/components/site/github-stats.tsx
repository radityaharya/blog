import { BookMarked, GitCommitHorizontal, GitPullRequest, Star, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { GithubStats } from '#/lib/types'
import { cn, compact } from '#/lib/utils'
import { SubHead } from './layout'

// Olive on paper, lime on night: --brand-text flips with the theme, so one ramp serves both.
const LEVELS = [
  'bg-muted',
  'bg-[color-mix(in_oklab,var(--brand-text)_30%,var(--muted))]',
  'bg-[color-mix(in_oklab,var(--brand-text)_55%,var(--muted))]',
  'bg-[color-mix(in_oklab,var(--brand-text)_78%,var(--muted))]',
  'bg-[var(--brand-text)]',
] as const
const LANG_FILLS = ['var(--foreground)', 'var(--brand-text)', 'var(--peach)', 'var(--aqua)', 'var(--lilac)', 'var(--input)']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAY_LABELS: Record<number, string> = { 1: 'Mon', 3: 'Wed', 5: 'Fri' }

type Day = GithubStats['days'][number]

const utc = (date: string) => new Date(`${date}T00:00:00Z`)
const longDate = (date: string) =>
  utc(date).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Quartiles of the busy days, so one huge day doesn't wash every other day out. */
function levelFn(days: Day[]) {
  const busy = days.map((d) => d.count).filter((c) => c > 0).sort((a, b) => a - b)
  const at = (q: number) => busy[Math.min(busy.length - 1, Math.floor(busy.length * q))] ?? 0
  const [q1, q2, q3] = [at(0.25), at(0.5), at(0.75)]
  return (count: number) => (count <= 0 ? 0 : count <= q1 ? 1 : count <= q2 ? 2 : count <= q3 ? 3 : 4)
}

function streaks(days: Day[]) {
  let longest = 0
  let run = 0
  for (const d of days) {
    run = d.count > 0 ? run + 1 : 0
    longest = Math.max(longest, run)
  }
  // Today may not have a commit yet, so a streak is still alive if yesterday had one.
  let current = 0
  let i = days.length - 1
  if (days[i] && days[i]!.count === 0) i--
  for (; i >= 0 && days[i]!.count > 0; i--) current++
  const busiest = days.reduce<Day | null>((best, d) => (!best || d.count > best.count ? d : best), null)
  const active = days.filter((d) => d.count > 0).length
  return { longest, current, busiest, active }
}

/** Weeks as columns, weekdays as rows, with month and weekday labels, placed explicitly on one grid. */
function Heatmap({ days, onHover }: { days: Day[]; onHover: (day: Day | null) => void }) {
  const level = useMemo(() => levelFn(days), [days])
  const scroller = useRef<HTMLDivElement>(null)
  const pad = utc(days[0]!.date).getUTCDay()
  const weeks = Math.ceil((pad + days.length) / 7)

  // On a phone the grid scrolls sideways; start at today.
  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [])

  const months: { week: number; label: string }[] = []
  let lastMonth = -1
  days.forEach((d, i) => {
    const week = Math.floor((pad + i) / 7)
    const month = utc(d.date).getUTCMonth()
    if (month !== lastMonth && (pad + i) % 7 === 0) {
      // The first partial column and the last few would collide with their neighbours.
      if (week >= 1 && week <= weeks - 3) months.push({ week, label: MONTHS[month]! })
      lastMonth = month
    }
  })

  // A short leading month would sit on top of the next label: drop it.
  for (let i = months.length - 2; i >= 0; i--) if (months[i + 1]!.week - months[i]!.week < 3) months.splice(i, 1)

  return (
    <div ref={scroller} className="-mx-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
      <div
        className="reveal-cells grid min-w-[40rem] gap-[3px]"
        style={{ gridTemplateColumns: `1.75rem repeat(${weeks}, minmax(0, 1fr))` }}
        role="img"
        aria-label={`${days.reduce((n, d) => n + d.count, 0)} contributions in the last year`}
        onMouseLeave={() => onHover(null)}
      >
        {months.map((m) => (
          <span
            key={m.week}
            className="mb-1 font-mono text-[11px] leading-none whitespace-nowrap text-muted-foreground"
            style={{ gridColumn: m.week + 2, gridRow: 1 }}
          >
            {m.label}
          </span>
        ))}
        {Object.entries(WEEKDAY_LABELS).map(([row, label]) => (
          <span
            key={label}
            className="flex items-center font-mono text-[11px] leading-none text-muted-foreground"
            style={{ gridColumn: 1, gridRow: Number(row) + 2 }}
          >
            {label}
          </span>
        ))}
        {days.map((d, i) => {
          const lv = level(d.count)
          const col = Math.floor((pad + i) / 7)
          const row = (pad + i) % 7
          return (
            <span
              key={d.date}
              onMouseEnter={() => onHover(d)}
              className={cn(
                'cell sq aspect-square rounded-[3px] outline-offset-1 hover:outline-[1.5px] hover:outline-foreground',
                lv > 0 && 'lit',
                LEVELS[lv],
              )}
              style={{ gridColumn: col + 2, gridRow: row + 2, '--c': col, '--r': row } as React.CSSProperties}
            />
          )
        })}
      </div>
    </div>
  )
}

function Legend() {
  return (
    <div className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground" aria-hidden>
      Less
      {LEVELS.map((cls, i) => (
        <span key={i} className={cn('size-3 rounded-[3px]', cls)} />
      ))}
      More
    </div>
  )
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className="mt-1 truncate font-display text-xl leading-none font-bold tracking-[-0.01em] tabular-nums">{value}</p>
      {note ? <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">{note}</p> : null}
    </div>
  )
}

function Activity({ data }: { data: GithubStats }) {
  const days = useMemo(() => data.days.slice(-371), [data.days])
  const [hover, setHover] = useState<Day | null>(null)
  const s = useMemo(() => streaks(days), [days])
  if (!days.length) return null

  return (
    <div className="flex min-w-0 flex-col rounded-2xl border border-border bg-card p-5 md:p-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-h-[3.25rem]">
          <p className="font-display text-[2.5rem] leading-none font-bold tracking-[-0.02em] tabular-nums">
            {hover ? hover.count : compact(data.totals.contributions)}
          </p>
          <p className="mt-1.5 text-[13px] text-muted-foreground" aria-live="polite">
            {hover ? `${hover.count === 1 ? 'contribution' : 'contributions'} on ${longDate(hover.date)}` : 'contributions in the last year'}
          </p>
        </div>
        <Legend />
      </div>

      <Heatmap days={days} onHover={setHover} />

      <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-border pt-5 sm:grid-cols-4">
        <Fact label="Current streak" value={plural(s.current, 'day')} />
        <Fact label="Longest streak" value={plural(s.longest, 'day')} />
        <Fact
          label="Busiest day"
          value={s.busiest && s.busiest.count > 0 ? String(s.busiest.count) : '—'}
          note={s.busiest && s.busiest.count > 0 ? longDate(s.busiest.date) : undefined}
        />
        <Fact label="Active days" value={`${Math.round((s.active / days.length) * 100)}%`} note={`${s.active} of ${days.length}`} />
      </div>
    </div>
  )
}

function Totals({ totals }: { totals: GithubStats['totals'] }) {
  const items: { label: string; value: number; icon: LucideIcon }[] = [
    { label: 'Commits this year', value: totals.commits, icon: GitCommitHorizontal },
    { label: 'Pull requests', value: totals.pullRequests, icon: GitPullRequest },
    { label: 'Public repos', value: totals.repos, icon: BookMarked },
    { label: 'Stars earned', value: totals.stars, icon: Star },
  ]
  return (
    <dl className="reveal-stagger grid grid-cols-2 overflow-hidden rounded-2xl border border-border bg-card lg:grid-cols-4">
      {items.map(({ label, value, icon: Icon }, i) => (
        <div
          key={label}
          className={cn(
            'flex flex-col justify-between gap-3 p-5 md:p-6',
            i % 2 === 1 && 'border-l border-border',
            i > 1 && 'border-t border-border lg:border-t-0',
            i > 0 && 'lg:border-l',
          )}
        >
          <dt className="flex items-start gap-2 text-[13px] leading-snug text-muted-foreground">
            <Icon className="size-4" strokeWidth={1.75} aria-hidden />
            {label}
          </dt>
          <dd className="font-display text-[clamp(2rem,1.6rem+1.2vw,2.75rem)] leading-none font-bold tracking-[-0.02em] tabular-nums">
            {compact(value)}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function Languages({ languages }: { languages: GithubStats['languages'] }) {
  const top = languages.slice(0, 5)
  const rest = languages.slice(5).reduce((n, l) => n + l.share, 0)
  const rows = rest > 0.004 ? [...top, { name: 'Other', share: rest }] : top
  const pct = (share: number) => (share < 0.01 ? '<1%' : `${Math.round(share * 100)}%`)

  return (
    <div className="flex flex-col rounded-2xl border border-border bg-card p-5 md:p-6">
      <p className="font-display text-lg leading-none font-bold tracking-[-0.01em]">Languages</p>
      <div className="reveal-cells mt-5 flex h-3 gap-[3px]" aria-hidden>
        {rows.map((l, i) => (
          <span
            key={l.name}
            className="cell sq min-w-1 first:rounded-l-full last:rounded-r-full"
            style={{ flexGrow: l.share, flexBasis: 0, background: LANG_FILLS[i], '--c': i * 4, '--r': 0 } as React.CSSProperties}
          />
        ))}
      </div>
      <ul className="mt-5 flex flex-1 flex-col justify-between gap-2.5">
        {rows.map((l, i) => (
          <li key={l.name} className="flex items-center gap-3 text-[15px]">
            <span className="size-2.5 shrink-0 rounded-full border border-border" style={{ background: LANG_FILLS[i] }} />
            <span className="min-w-0 flex-1 truncate">{l.name}</span>
            <span className="font-mono text-[13px] text-muted-foreground tabular-nums">{pct(l.share)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Accounts({ accounts }: { accounts: GithubStats['accounts'] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {accounts.map((a) => (
        <li key={a.login}>
          <a
            href={`https://github.com/${a.login}`}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center gap-2 font-mono text-[13px] text-muted-foreground no-underline transition-colors hover:text-foreground"
          >
            {a.avatarUrl ? <img src={a.avatarUrl} alt="" loading="lazy" className="size-5 rounded-full border border-border" /> : null}
            <span className="group-hover:underline">@{a.login}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}

/** Commits, contributions and languages, summed across every connected GitHub account. */
export function GithubStatsBlock({ data }: { data: GithubStats }) {
  return (
    <div>
      <SubHead title="On GitHub">
        <Accounts accounts={data.accounts} />
      </SubHead>

      <div className="grid gap-5">
        <Totals totals={data.totals} />
        <div className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <Activity data={data} />
          <Languages languages={data.languages} />
        </div>
      </div>
    </div>
  )
}
