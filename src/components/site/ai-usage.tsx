import { useQuery } from '@tanstack/react-query'
import { aiUsageQuery } from '#/lib/queries'
import { cn, formatDate } from '#/lib/utils'
import { SubHead } from './layout'

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

/** Total tokens and the five most used models. Renders nothing until a proxy is connected in Settings. */
export function AiUsageBlock() {
  const { data } = useQuery(aiUsageQuery())
  if (!data?.models.length) return null
  const max = data.models[0]!.tokens

  return (
    <div>
      <SubHead title="Tokenmaxxing">{data.since ? <p className="type-meta">Since {formatDate(Date.parse(data.since))}</p> : null}</SubHead>
      <div className="surface reveal grid grid-cols-[minmax(0,1fr)] gap-8 p-5 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-10 md:p-7">
        <p>
          <span className="type-section block tabular-nums">{compact.format(data.total)}</span>
          <span className="mt-2 block text-[15px] text-muted-foreground">tokens and counting</span>
        </p>
        <ol className="space-y-4 border-t border-border pt-6 md:border-t-0 md:border-l md:pt-0 md:pl-10" aria-label="Top models by tokens">
          {data.models.map((m, i) => (
            <li key={m.name} className="text-[15px]">
              <span className="mb-1.5 flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate">{m.name}</span>
                <span className="font-mono text-[13px] text-muted-foreground tabular-nums">{compact.format(m.tokens)}</span>
              </span>
              <span className="block h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                <span
                  className={cn('reveal-grow block h-full min-w-2 rounded-full', i === 0 ? 'bg-brand-text' : 'bg-foreground')}
                  style={{ width: `${(m.tokens / max) * 100}%` }}
                />
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
