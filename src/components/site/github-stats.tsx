import { useMemo, useState } from 'react'
import { BookMarked, GitCommitHorizontal, GitPullRequest, Star, type LucideIcon } from 'lucide-react'
import type { GithubStats } from '#/lib/types'
import { cn } from '#/lib/utils'
import { SubHead } from './layout'

// Olive on paper, lime on night: --brand-text flips with the theme, so one ramp serves both.
const LEVELS = [
  'bg-muted',
  'bg-[color-mix(in_oklab,var(--brand-text)_30%,var(--muted))]',
  'bg-[color-mix(in_oklab,var(--brand-text)_55%,var(--muted))]',
  'bg-[color-mix(in_oklab,var(--brand-text)_78%,var(--muted))]',
  'bg-[var(--brand-text)]',
] as const
// Ink, olive, two accents, then neutrals: never more than two of the pastel fills together.
const LANG_FILLS = ['var(--foreground)', 'var(--brand-text)', 'var(--peach)', 'var(--aqua)', 'var(--input)', 'var(--border)']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAY_LABELS: Record<number, string> = { 1: 'Mon', 3: 'Wed', 5: 'Fri' }

type Day = GithubStats['days'][number]

const utc = (date: string) => new Date(`${date}T00:00:00Z`)
const longDate = (date: string) =>
  utc(date).toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const shortDate = (date: string) => utc(date).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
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
  let active = 0
  let busiest: Day | null = null
  for (const d of days) {
    if (d.count > 0) active++
    if (d.count > (busiest?.count ?? 0)) busiest = d
    run = d.count > 0 ? run + 1 : 0
    longest = Math.max(longest, run)
  }
  // Today may not have a commit yet, so a streak is still alive if yesterday had one.
  let current = 0
  let i = days.length - 1
  if (days[i] && days[i]!.count === 0) i--
  for (; i >= 0 && days[i]!.count > 0; i--) current++
  return { longest, current, active, busiest }
}

/** Weeks shown on a phone: as many as fit at a size you can still read. Larger screens show the full year. */
const PHONE_WEEKS = 24

/**
 * Weeks as columns, weekdays as rows, placed explicitly on one grid. On a phone the grid starts at a later
 * column (`--from`), so older weeks drop out instead of scrolling sideways.
 */
function Heatmap({ days, onHover }: { days: Day[]; onHover: (day: Day | null) => void }) {
  const level = useMemo(() => levelFn(days), [days])
  const pad = utc(days[0]!.date).getUTCDay()
  const weeks = Math.ceil((pad + days.length) / 7)
  const from = Math.max(0, weeks - PHONE_WEEKS)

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

  const early = (week: number) => week < from && 'max-md:hidden'
  const column = (week: number) => ({ gridColumn: `calc(${week + 2} - var(--from))` })
  // Plain strings and one delegated handler: this renders 365 squares, so per-square work adds up on a phone.
  const hovered = (e: React.MouseEvent) => {
    const i = (e.target as HTMLElement).dataset.i
    if (i) onHover(days[Number(i)]!)
  }

  return (
    <div
      className="reveal-cells grid gap-x-[3px] [--from:var(--phone-from)] md:gap-x-1 md:[--from:0] [grid-template-columns:0_repeat(calc(var(--weeks)-var(--from)),minmax(0,1fr))] md:[grid-template-columns:2rem_repeat(var(--weeks),minmax(0,1fr))]"
      style={{ '--weeks': weeks, '--phone-from': from } as React.CSSProperties}
      role="img"
      aria-label={`${days.reduce((n, d) => n + d.count, 0)} contributions in the last year`}
      onMouseOver={hovered}
      onMouseLeave={() => onHover(null)}
    >
      {months.map((m) => (
        <span
          key={m.week}
          className={cn('mb-2.5 w-0 font-mono text-xs leading-none whitespace-nowrap text-muted-foreground', early(m.week))}
          style={{ ...column(m.week), gridRow: 1 }}
        >
          {m.label}
        </span>
      ))}
      <div className="hidden h-0 min-h-full grid-rows-7 gap-1 md:grid" style={{ gridColumn: 1, gridRow: 2 }}>
        {Object.entries(WEEKDAY_LABELS).map(([row, label]) => (
          <span key={label} className="flex items-center font-mono text-xs leading-none text-muted-foreground" style={{ gridRow: Number(row) + 1 }}>
            {label}
          </span>
        ))}
      </div>
      {Array.from({ length: weeks }, (_, week) => {
        const start = Math.max(0, week * 7 - pad)
        return (
          <div
            key={week}
            className={cn('cells grid content-start gap-[3px] md:gap-1', early(week))}
            style={{ ...column(week), gridRow: 2, '--c': `calc(${week} - var(--from))` } as React.CSSProperties}
          >
            {days.slice(start, (week + 1) * 7 - pad).map((d, n) => {
              const i = start + n
              return (
                <span
                  key={d.date}
                  data-i={i}
                  className={`cell sq aspect-square rounded-[3px] ${LEVELS[level(d.count)]}${i === days.length - 1 ? ' today' : ''}`}
                  style={i === 0 && pad ? { gridRow: pad + 1 } : undefined}
                />
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

function Legend() {
  return (
    <div className="flex items-center gap-1 font-mono text-xs text-muted-foreground" aria-hidden>
      <span className="mr-1">Less</span>
      {LEVELS.map((cls, i) => (
        <span key={i} className={cn('cell sq size-3 rounded-[3px]', cls)} />
      ))}
      <span className="ml-1">More</span>
    </div>
  )
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1">
        <span className="type-sub block tabular-nums">{value}</span>
        {note ? <span className="type-meta mt-1 block">{note}</span> : null}
      </dd>
    </div>
  )
}

function Activity({ data }: { data: GithubStats }) {
  // GitHub's calendar pads out to whole weeks: keep exactly one year, ending today.
  const days = useMemo(() => data.days.slice(-365), [data.days])
  const [hover, setHover] = useState<Day | null>(null)
  const s = useMemo(() => streaks(days), [days])
  if (!days.length) return null

  return (
    <div className="surface reveal flex min-w-0 flex-col p-5 md:p-7">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <p className="min-w-0">
          <span className="type-section block tabular-nums">{(hover ? hover.count : data.totals.contributions).toLocaleString('en')}</span>
          <span className="mt-2 block text-[15px] text-muted-foreground">
            {hover ? `${hover.count === 1 ? 'contribution' : 'contributions'} on ${longDate(hover.date)}` : 'contributions in the last year'}
          </span>
        </p>
        <Legend />
      </div>
      <Heatmap days={days} onHover={setHover} />
      <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-6 border-t border-border pt-6 sm:grid-cols-4">
        <Fact label="Current streak" value={plural(s.current, 'day')} />
        <Fact label="Longest streak" value={plural(s.longest, 'day')} />
        {s.busiest ? <Fact label="Busiest day" value={s.busiest.count.toLocaleString('en')} note={shortDate(s.busiest.date)} /> : null}
        <Fact label="Active days" value={`${Math.round((s.active / days.length) * 100)}%`} note={`${s.active} of ${days.length}`} />
      </dl>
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
    <dl className="surface reveal grid grid-cols-2 overflow-hidden lg:grid-cols-4">
      {items.map(({ label, value, icon: Icon }, i) => (
        <div
          key={label}
          className={cn(
            'flex min-w-0 flex-col justify-between gap-4 border-border p-5 md:p-7',
            i % 2 === 1 && 'border-l',
            i > 1 && 'border-t lg:border-t-0',
            i > 0 && 'lg:border-l',
          )}
        >
          <dt className="flex items-start gap-2 text-sm leading-snug text-muted-foreground">
            <Icon className="mt-px size-4 shrink-0" aria-hidden />
            {label}
          </dt>
          <dd className="type-section tabular-nums">{value.toLocaleString('en')}</dd>
        </div>
      ))}
    </dl>
  )
}

function Languages({ languages }: { languages: GithubStats['languages'] }) {
  const top = languages.slice(0, 5)
  const rest = languages.slice(5).reduce((n, l) => n + l.share, 0)
  const rows = rest > 0.004 ? [...top, { name: 'Other', share: rest }] : top
  if (!rows.length) return null
  const pct = (share: number) => (share < 0.01 ? '<1%' : `${Math.round(share * 100)}%`)

  return (
    <div className="surface reveal flex min-w-0 flex-col p-5 md:p-7">
      <h4 className="type-sub">Languages</h4>
      <div className="reveal-cells mt-6 flex h-3 gap-1" aria-hidden>
        {rows.map((l, i) => (
          <span
            key={l.name}
            className="cells min-w-1.5 rounded-full"
            style={{ flexGrow: l.share, flexBasis: 0, background: LANG_FILLS[i], '--c': i * 4 } as React.CSSProperties}
          />
        ))}
      </div>
      <ul className="mt-6 flex flex-1 flex-col justify-between gap-3" aria-label="Languages">
        {rows.map((l, i) => (
          <li key={l.name} className="flex min-w-0 items-center gap-3 text-[15px]">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: LANG_FILLS[i] }} aria-hidden />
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
    <ul className="flex flex-wrap items-center gap-x-5">
      {accounts.map((a) => (
        <li key={a.login}>
          <a
            href={`https://github.com/${a.login}`}
            target="_blank"
            rel="noopener noreferrer"
            className="group tap type-meta inline-flex items-center gap-2 no-underline transition-colors hover:text-foreground"
          >
            {a.avatarUrl ? <img src={a.avatarUrl} alt="" width={20} height={20} loading="lazy" className="size-5 rounded-full" /> : null}
            <span className="link-line">@{a.login}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}

/** Same shapes and heights as the loaded cards, so nothing moves when the numbers arrive. */
export function GithubStatsSkeleton() {
  return (
    <div aria-hidden>
      <SubHead title="On GitHub" />
      <div className="grid animate-pulse gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="surface h-[14.875rem] md:h-[16.75rem] lg:col-span-2 lg:h-[9.125rem]" />
        <div className="surface h-[29rem] md:h-[24.625rem] lg:h-[25.875rem]" />
        <div className="surface h-[20.625rem] lg:h-auto" />
      </div>
    </div>
  )
}

/** Totals, the year as squircles, and languages, summed across every connected GitHub account. */
export function GithubStatsBlock({ data }: { data: GithubStats }) {
  return (
    <div className="offscreen [--h:1180px] [--h-md:640px]">
      <SubHead title="On GitHub">
        <Accounts accounts={data.accounts} />
      </SubHead>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <Totals totals={data.totals} />
        <div className="grid grid-cols-[minmax(0,1fr)] items-stretch gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <Activity data={data} />
          <Languages languages={data.languages} />
        </div>
      </div>
    </div>
  )
}
