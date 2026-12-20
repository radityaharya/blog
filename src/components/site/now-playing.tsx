import { useQuery } from '@tanstack/react-query'
import { nowPlayingQuery } from '#/lib/queries'
import { cn } from '#/lib/utils'

function Equalizer({ playing }: { playing: boolean }) {
  return (
    <span className="flex h-3.5 items-end gap-[2px]" aria-hidden>
      {[0, 0.25, 0.5].map((delay) => (
        <span
          key={delay}
          className={cn('block w-[3px] rounded-full bg-brand-text', playing ? 'animate-[eq_0.9s_ease-in-out_infinite]' : 'h-1')}
          style={playing ? { animationDelay: `${delay}s` } : undefined}
        />
      ))}
    </span>
  )
}

/** Spotify now playing (or last played). Renders nothing when Spotify isn't connected. */
export function NowPlayingCard({ className }: { className?: string }) {
  const { data } = useQuery(nowPlayingQuery())
  if (!data) return null
  return (
    <a
      href={data.url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        'group flex items-center gap-3 rounded-xl border border-border bg-card p-3 no-underline transition-colors hover:border-input',
        className,
      )}
    >
      {data.image ? (
        <img src={data.image} alt="" width={56} height={56} className="size-14 shrink-0 rounded-lg object-cover" />
      ) : (
        <span className="size-14 shrink-0 rounded-lg bg-muted" />
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          <Equalizer playing={data.isPlaying} />
          {data.isPlaying ? 'Now playing' : 'Last played'}
        </span>
        <span className="mt-0.5 block truncate text-[15px] font-semibold">{data.title}</span>
        <span className="block truncate text-[13px] text-muted-foreground">{data.artist}</span>
      </span>
    </a>
  )
}
