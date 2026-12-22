import { useQuery } from '@tanstack/react-query'
import { aiUsageQuery } from '#/lib/queries'
import type { TokenCounts } from '#/lib/types'
import { cn, formatDate } from '#/lib/utils'
import { SubHead } from './layout'
import { RollingNumber } from './rolling-number'

const compactFmt = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const compact = (n: number) => compactFmt.format(n)
const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : '0%')

const KINDS: { key: keyof TokenCounts; label: string }[] = [
  { key: 'input', label: 'New input' },
  { key: 'cached', label: 'Cached' },
  { key: 'output', label: 'Output' },
  { key: 'reasoning', label: 'Reasoning' },
]

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1">
        <span className="type-sub block tabular-nums">{value}</span>
        {note ? <span className="type-meta mt-1 block">{note}</span> : null}
      </dd>
    </div>
  )
}

/** Token totals and the five most used models. Renders nothing until a proxy is connected in Settings. */
export function AiUsageBlock() {
  const { data } = useQuery(aiUsageQuery())
  if (!data?.models.length) return null
  const { totals, busiest, activeDays, models } = data
  const max = models[0]!.total

  return (
    <div>
      <SubHead title="Tokenmaxxing">{data.since ? <p className="type-meta">Since {formatDate(Date.parse(data.since))}</p> : null}</SubHead>
      <div className="surface reveal p-5 md:p-7">
        <p>
          <span className="type-section block" title="Counts up at the average pace of the last 7 days">
            <RollingNumber value={totals.total} since={data.at} perDay={data.perDay} />
          </span>
          <span className="mt-2 block text-[15px] text-muted-foreground">tokens and counting</span>
        </p>
        <dl className="mt-7 grid grid-cols-2 gap-6 border-t border-border pt-6 sm:grid-cols-3 lg:grid-cols-6">
          <Fact label="New input" value={compact(totals.input)} />
          <Fact label="Cached" value={compact(totals.cached)} note={`${pct(totals.cached, totals.input + totals.cached)} of input`} />
          <Fact label="Output" value={compact(totals.output)} />
          <Fact label="Reasoning" value={compact(totals.reasoning)} note={`${pct(totals.reasoning, totals.output)} of output`} />
          {activeDays ? <Fact label="Daily average" value={compact(totals.total / activeDays)} note={`${activeDays} active days`} /> : null}
          {busiest ? <Fact label="Busiest day" value={compact(busiest.tokens)} note={formatDate(Date.parse(busiest.day))} /> : null}
        </dl>
        <h4 className="type-sub mt-7 border-t border-border pt-6">Top models</h4>
        <ol className="mt-6 space-y-7">
          {models.map((m, i) => (
            <li key={m.name}>
              <div className="mb-2 flex items-baseline justify-between gap-3 text-[15px]">
                <span className="min-w-0 truncate font-medium">{m.name}</span>
                <span className="shrink-0 font-mono text-[13px] tabular-nums">
                  {compact(m.total)} <span className="text-muted-foreground">· {pct(m.total, totals.total)}</span>
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div
                  className={cn('reveal-grow h-full min-w-2 rounded-full', i === 0 ? 'bg-brand-text' : 'bg-foreground')}
                  style={{ width: `${(m.total / max) * 100}%` }}
                />
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-4">
                {KINDS.map(({ key, label }) => (
                  <div key={key} className="flex items-baseline justify-between gap-2 sm:justify-start">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-mono tabular-nums">{compact(m[key])}</dd>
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
