import { useState } from 'react'
import type { SpotifyListening } from '#/lib/types'
import { cn, formatDate } from '#/lib/utils'
import { Fact } from './ai-usage'
import { RollingNumber } from './rolling-number'

const monthFmt = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const shortFmt = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' })
const at = (month: string) => Date.parse(`${month}-01`)

const minutes = (ms: number) => Math.round(ms / 60_000)
const count = (ms: number) => minutes(ms).toLocaleString('en')
const plays = (n: number) => `${n.toLocaleString('en')} play${n === 1 ? '' : 's'}`

/** Minutes of music, with a bar a month. Picking a bar shows what that month sounded like; picking it again goes back. */
export function Listening({ data }: { data: SpotifyListening }) {
  const [picked, setPicked] = useState<string | null>(null)
  const { months } = data
  const month = months.find((m) => m.month === picked)
  const shown = month ?? data.all
  const max = Math.max(1, ...months.map((m) => m.ms))
  const lit = month ?? months.find((m) => m.ms === max)
  const caption = !month
    ? `minutes of music since ${formatDate(Date.parse(data.since))}`
    : `minutes in ${monthFmt.format(at(month.month))}${month === months.at(-1) ? ' so far' : ''}`

  return (
    <div className="surface reveal p-5 md:p-7">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="relative flex flex-col items-start">
          <h4 className="type-sub">Time listening</h4>
          <p className="mt-5" aria-live="polite">
            <span className="type-section block">
              <RollingNumber value={minutes(shown.ms)} since={0} perDay={0} />
            </span>
            <span className="mt-2 block text-[15px] text-muted-foreground">{caption}</span>
          </p>
          <button
            type="button"
            onClick={() => setPicked(null)}
            disabled={!month}
            className={cn(
              'tap cursor-pointer text-[15px] font-medium text-brand-text transition-opacity duration-(--duration-base) max-lg:absolute max-lg:-top-2.5 max-lg:right-0 lg:mt-auto',
              !month && 'pointer-events-none opacity-0',
            )}
          >
            <span className="link-line">Back to total</span>
          </button>
        </div>
        <div role="group" aria-label="Minutes by month" className="reveal-cells flex h-40 gap-1.5 sm:h-48 sm:gap-2.5">
          {months.map((m, i) => (
            <button
              key={m.month}
              type="button"
              aria-pressed={m === month}
              aria-label={`${monthFmt.format(at(m.month))}, ${count(m.ms)} minutes`}
              onClick={() => setPicked(m === month ? null : m.month)}
              className="group/bar flex min-w-0 flex-1 cursor-pointer flex-col rounded-md"
            >
              <span className="relative block w-full flex-1 sm:mt-6">
                <span
                  className="absolute inset-x-0 flex justify-center font-mono text-xs leading-none text-muted-foreground tabular-nums max-sm:hidden"
                  style={{ bottom: `calc(${(m.ms / max) * 100}% + 8px)` }}
                >
                  {count(m.ms)}
                </span>
                <span
                  className="cells absolute inset-x-0 bottom-0 block min-h-1 origin-bottom"
                  style={{ height: `${(m.ms / max) * 100}%`, '--c': i * 3 } as React.CSSProperties}
                >
                  <span
                    className={cn(
                      'block h-full rounded-md transition-colors duration-(--duration-base)',
                      m === lit ? 'bg-brand-text' : month ? 'bg-foreground/25 group-hover/bar:bg-foreground/50' : 'bg-foreground group-hover/bar:bg-foreground/75',
                    )}
                  />
                </span>
              </span>
              <span
                className={cn(
                  'mt-2.5 block text-center font-mono text-xs leading-none transition-colors duration-(--duration-base)',
                  m === month ? 'text-foreground' : 'text-muted-foreground group-hover/bar:text-foreground',
                )}
              >
                {shortFmt.format(at(m.month)).slice(0, 1)}
                <span className="max-sm:hidden">{shortFmt.format(at(m.month)).slice(1)}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
      <dl className="mt-7 grid grid-cols-2 gap-6 border-t border-border pt-6 lg:grid-cols-4">
        <Fact label="Top artist" value={shown.artist?.name ?? '–'} note={shown.artist ? `${count(shown.artist.ms)} min` : ' '} />
        <Fact label="On repeat" value={shown.track?.title ?? '–'} note={shown.track ? `${plays(shown.track.plays)} · ${shown.track.artist}` : ' '} />
        <Fact label="Daily average" value={`${count(shown.ms / Math.max(1, shown.days))} min`} note={`${plays(shown.plays)} in total`} />
        <Fact label="Longest day" value={shown.busiest ? `${count(shown.busiest.ms)} min` : '–'} note={shown.busiest ? formatDate(Date.parse(shown.busiest.day)) : ' '} />
      </dl>
    </div>
  )
}
