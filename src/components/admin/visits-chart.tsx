import type { VisitStats } from '#/lib/types'
import { cn } from '#/lib/utils'

const dayFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const weekdayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' })

/** Views per day (UTC days, as the server counts them). Up to 7 bars carry their own numbers; longer ranges show the peak. */
export function VisitsChart({ series, className }: { series: VisitStats['series']; className?: string }) {
  const peak = Math.max(1, ...series.map((d) => d.n))
  const few = series.length <= 7
  const peakAt = series.findIndex((d) => d.n === peak)
  const total = series.reduce((sum, d) => sum + d.n, 0)
  const step = Math.ceil(series.length / 5)
  return (
    <figure className={cn('m-0', className)}>
      <div
        role="img"
        aria-label={`${total} page views from ${dayFmt.format(series[0]?.day ?? 0)} to ${dayFmt.format(series.at(-1)?.day ?? 0)}, most in a day: ${total ? peak : 0}`}
        className={cn('flex h-32 items-end', few ? 'gap-2' : 'gap-px sm:gap-[3px]')}
      >
        {series.map((d, i) => (
          <div key={d.day} className="group/bar relative flex h-full min-w-0 flex-1 flex-col justify-end" title={`${dayFmt.format(d.day)}: ${d.n} ${d.n === 1 ? 'view' : 'views'}`}>
            {few || (i === peakAt && total > 0) ? (
              <span className={cn('pb-1 text-center font-mono text-xs whitespace-nowrap text-muted-foreground', !few && 'absolute left-1/2 -translate-x-1/2')} style={few ? undefined : { bottom: `calc((100% - 1.25rem) * ${d.n / peak})` }}>
                {d.n}
              </span>
            ) : null}
            <div
              className={cn('w-full rounded-t-[4px] transition-opacity', d.n ? 'bg-aqua group-hover/bar:opacity-80' : 'bg-border')}
              style={{ height: d.n ? `max(3px, calc((100% - 1.25rem) * ${d.n / peak}))` : '2px' }}
            />
          </div>
        ))}
      </div>
      <div aria-hidden className={cn('mt-1.5 flex text-xs text-muted-foreground', few ? 'gap-2 text-center' : 'justify-between')}>
        {few
          ? series.map((d) => (
              <span key={d.day} className="min-w-0 flex-1">
                {series.length === 1 ? dayFmt.format(d.day) : weekdayFmt.format(d.day)}
              </span>
            ))
          : series.filter((_, i) => i % step === 0 || i === series.length - 1).map((d) => <span key={d.day}>{dayFmt.format(d.day)}</span>)}
      </div>
    </figure>
  )
}
