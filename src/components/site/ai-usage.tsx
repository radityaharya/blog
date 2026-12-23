import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { aiUsageQuery } from '#/lib/queries'
import type { TokenCounts } from '#/lib/types'
import { cn, formatDate } from '#/lib/utils'
import { SubHead } from './layout'
import { RollingNumber, RollingText } from './rolling-number'

const compactFmt = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const compact = (n: number) => compactFmt.format(n)
const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : '0%')

const KINDS: { key: keyof TokenCounts; label: string }[] = [
  { key: 'input', label: 'New input' },
  { key: 'cached', label: 'Cached' },
  { key: 'output', label: 'Output' },
  { key: 'reasoning', label: 'Reasoning' },
]

const PERIODS = [
  { key: 'today', label: 'Today', caption: 'tokens so far today' },
  { key: 'month', label: 'This month', caption: 'tokens so far this month' },
  { key: 'all', label: 'All time', caption: 'tokens and counting' },
] as const
type PeriodKey = (typeof PERIODS)[number]['key']

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1">
        <span className="type-sub block">
          <RollingText text={value} />
        </span>
        {note ? <span className="type-meta mt-1 block">{note}</span> : null}
      </dd>
    </div>
  )
}

/** Token totals and the five most used models. Renders nothing until a proxy is connected in Settings. */
export function AiUsageBlock() {
  const { data } = useQuery(aiUsageQuery())
  const [picked, setPicked] = useState<PeriodKey>('all')
  if (!data?.all.models.length) return null
  const options = PERIODS.filter((p) => data[p.key])
  const current = options.find((p) => p.key === picked) ?? PERIODS[2]
  const { totals, busiest, activeDays, models } = data[current.key] ?? data.all
  const max = models[0]?.total ?? 1
  const manyDays = current.key !== 'today'

  return (
    <div>
      <SubHead title="Tokenmaxxing">{data.since ? <p className="type-meta">Since {formatDate(Date.parse(data.since))}</p> : null}</SubHead>
      <div className="surface reveal p-5 md:p-7">
        <div className="flex flex-col-reverse items-start justify-between gap-x-8 gap-y-6 sm:flex-row">
          <p>
            <span className="type-section block" title="Counts up at the average pace of the last 7 days">
              <RollingNumber value={totals.total} since={data.at} perDay={data.perDay} />
            </span>
            <span className="mt-2 block text-[15px] text-muted-foreground">{current.caption}</span>
          </p>
          {options.length > 1 ? (
            <div role="group" aria-label="Period" className="flex gap-0.5 rounded-lg bg-muted p-[3px] max-sm:w-full">
              {options.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  aria-pressed={p === current}
                  onClick={() => setPicked(p.key)}
                  className={cn(
                    'pressable h-10 cursor-pointer rounded-sm px-3.5 text-[13px] whitespace-nowrap max-sm:flex-1 sm:h-[30px]',
                    p === current ? 'bg-card font-semibold text-foreground' : 'font-medium text-muted-foreground hover:text-foreground',
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <dl className={cn('mt-7 grid grid-cols-2 gap-6 border-t border-border pt-6', manyDays ? 'sm:grid-cols-3 lg:grid-cols-6' : 'sm:grid-cols-4')}>
          <Fact label="New input" value={compact(totals.input)} />
          <Fact label="Cached" value={compact(totals.cached)} note={`${pct(totals.cached, totals.input + totals.cached)} of input`} />
          <Fact label="Output" value={compact(totals.output)} />
          <Fact label="Reasoning" value={compact(totals.reasoning)} note={`${pct(totals.reasoning, totals.output)} of output`} />
          {manyDays && activeDays ? <Fact label="Daily average" value={compact(totals.total / activeDays)} note={`${activeDays} active day${activeDays === 1 ? '' : 's'}`} /> : null}
          {manyDays && busiest ? <Fact label="Busiest day" value={compact(busiest.tokens)} note={formatDate(Date.parse(busiest.day))} /> : null}
        </dl>
        <h4 className="type-sub mt-7 border-t border-border pt-6">Top models</h4>
        {models.length ? null : <p className="mt-4 text-[15px] text-muted-foreground">Nothing yet. Give it a minute.</p>}
        <ol className="mt-6 space-y-7 empty:hidden">
          {models.map((m, i) => (
            // By rank, so the bars slide to their new length when the period changes.
            <li key={i}>
              <div className="mb-2 flex items-baseline justify-between gap-3 text-[15px]">
                <span className="min-w-0 truncate font-medium">{m.name}</span>
                <span className="shrink-0 font-mono text-[13px] tabular-nums">
                  <RollingText text={compact(m.total)} />{' '}
                  <span className="text-muted-foreground">
                    · <RollingText text={pct(m.total, totals.total)} />
                  </span>
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div
                  className="h-full min-w-2 transition-[width] duration-(--duration-enter) ease-(--ease-out)"
                  style={{ width: `${(m.total / max) * 100}%` }}
                >
                  <div className={cn('reveal-grow h-full rounded-full', i === 0 ? 'bg-brand-text' : 'bg-foreground')} />
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-4">
                {KINDS.map(({ key, label }) => (
                  <div key={key} className="flex items-baseline justify-between gap-2 sm:justify-start">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-mono">
                      <RollingText text={compact(m[key])} />
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
