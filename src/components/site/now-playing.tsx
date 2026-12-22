import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, History } from 'lucide-react'
import { nowPlayingQuery, spotifyListeningQuery, spotifyTopQuery } from '#/lib/queries'
import type { NowPlaying, SpotifyListening, SpotifyTop } from '#/lib/types'
import { cn, formatDate, timeAgo } from '#/lib/utils'
import { SubHead } from './layout'

export function Equalizer({ className }: { className?: string }) {
  return (
    <span className={cn('flex h-3 items-end gap-[2px]', className)} aria-hidden>
      {[0, 0.25, 0.5].map((delay) => (
        <span
          key={delay}
          className="block h-full w-[3px] origin-bottom rounded-full bg-current motion-safe:animate-[eq_0.9s_ease-in-out_infinite] motion-reduce:scale-y-50"
          style={{ animationDelay: `${delay}s` }}
        />
      ))}
    </span>
  )
}

function Cover({ src, className }: { src: string | null; className?: string }) {
  return src ? (
    <img src={src} alt="" width={300} height={300} loading="lazy" decoding="async" className={cn('shrink-0 bg-muted object-cover', className)} />
  ) : (
    <span className={cn('shrink-0 bg-muted', className)} />
  )
}

/** The record on the turntable: cover first, then what it is. */
function Playing({ track }: { track: NowPlaying }) {
  return (
    <a href={track.url} target="_blank" rel="noopener noreferrer" className="group surface card-link reveal flex min-w-0 flex-col p-4">
      <span className="relative block overflow-hidden rounded-xl">
        <Cover src={track.image} className={cn('block aspect-square w-full', 'transition-transform duration-(--duration-enter) ease-(--ease-out) group-hover:scale-[1.03]')} />
        <span
          className="absolute top-3 left-3 flex h-8 items-center gap-2 rounded-full border border-border bg-card px-3 font-mono text-xs leading-none text-foreground"
          suppressHydrationWarning
        >
          {track.isPlaying ? <Equalizer /> : <History className="size-3.5" aria-hidden />}
          {track.isPlaying ? 'Listening now' : track.playedAt ? `Played ${timeAgo(track.playedAt)}` : 'Last played'}
        </span>
      </span>
      <span className="flex min-w-0 flex-1 items-end justify-between gap-3 px-1 pt-5 pb-1">
        <span className="min-w-0">
          <span className="type-title line-clamp-2 [overflow-wrap:anywhere]">{track.title}</span>
          <span className="mt-1.5 block truncate text-[15px] text-muted-foreground">{track.artist}</span>
        </span>
        <ArrowUpRight
          className="mb-0.5 size-5 shrink-0 text-muted-foreground transition-transform duration-(--duration-base) ease-(--ease-out) group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
          aria-hidden
        />
      </span>
    </a>
  )
}

function TopTracks({ tracks }: { tracks: SpotifyTop['tracks'] }) {
  return (
    <div className="surface reveal flex min-w-0 flex-col p-5 md:p-7">
      <h4 className="type-sub mb-3">Top tracks</h4>
      <ol className="flex flex-1 flex-col">
        {tracks.map((t, i) => (
          <li key={t.url} className="flex-1 border-t border-border first:border-t-0">
            <a
              href={t.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group -mx-3 flex h-full min-w-0 items-center gap-4 rounded-xl px-3 py-3 no-underline transition-colors duration-(--duration-fast) hover:bg-muted/60"
            >
              <span className="w-5 shrink-0 text-center font-display text-xl leading-none font-bold text-muted-foreground tabular-nums transition-colors group-hover:text-foreground">
                {i + 1}
              </span>
              <Cover src={t.image} className="size-12 rounded-lg transition-transform duration-(--duration-base) ease-(--ease-out) group-hover:scale-105" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">{t.title}</span>
                <span className="block truncate text-sm text-muted-foreground">{t.artist}</span>
              </span>
              {t.album ? <span className="hidden max-w-[11rem] truncate text-right font-mono text-xs text-muted-foreground xl:block">{t.album}</span> : null}
            </a>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** Portraits. On a phone the first two are larger, so five of them fill the row evenly. */
function TopArtists({ artists }: { artists: SpotifyTop['artists'] }) {
  return (
    <div className="min-w-0">
      <h4 className="type-sub mb-6">Top artists</h4>
      <ol className="reveal-stagger grid grid-cols-6 gap-x-4 gap-y-6 sm:grid-cols-5 md:gap-x-5">
        {artists.slice(0, 5).map((a, i) => (
          <li key={a.url} className={cn('min-w-0 sm:col-span-1', i < 2 ? 'col-span-3' : 'col-span-2')}>
            <a href={a.url} target="_blank" rel="noopener noreferrer" className="group block no-underline">
              <span className="relative block">
                <Cover
                  src={a.image}
                  className="block aspect-square w-full rounded-full transition-transform duration-(--duration-base) ease-(--ease-out) group-hover:scale-[1.04]"
                />
                <span className="absolute top-0 left-0 grid size-7 place-items-center rounded-full border border-border bg-card font-mono text-xs leading-none tabular-nums">
                  {i + 1}
                </span>
              </span>
              <span className="mt-3 block truncate text-[15px] font-medium">{a.name}</span>
              {a.genre ? <span className="block truncate text-[13px] text-muted-foreground">{a.genre}</span> : null}
            </a>
          </li>
        ))}
      </ol>
    </div>
  )
}

function Genres({ genres }: { genres: SpotifyTop['genres'] }) {
  const rows = genres.slice(0, 5)
  const max = Math.max(1, ...rows.map((g) => g.count))
  return (
    <div className="min-w-0">
      <h4 className="type-sub mb-6">Genres</h4>
      <ul className="space-y-4">
        {rows.map((g, i) => (
          <li key={g.name} className="text-[15px]">
            <span className="mb-1.5 flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate">{g.name}</span>
              <span className="font-mono text-[13px] text-muted-foreground tabular-nums">{g.count}</span>
            </span>
            <span className="block h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
              <span
                className={cn('reveal-grow block h-full rounded-full', i === 0 ? 'bg-brand-text' : 'bg-foreground')}
                style={{ width: `${(g.count / max) * 100}%` }}
              />
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** 125 minutes -> "2h 5m"; 30 hours -> "30h". */
function duration(ms: number) {
  const min = Math.round(ms / 60_000)
  if (min < 60) return `${min}m`
  const h = Math.floor(min / 60)
  return h >= 10 || min % 60 === 0 ? `${h}h` : `${h}h ${min % 60}m`
}

/** One figure, for the widest window the log really covers, so a young log never repeats itself. */
function listeningLine(d: SpotifyListening) {
  if (d.totalMs <= 0) return null
  if (d.totalMs > d.monthMs) return `${duration(d.monthMs)} in the past 30 days`
  if (d.monthMs > d.weekMs) return `${duration(d.weekMs)} in the past 7 days`
  return `${duration(d.totalMs)} since ${formatDate(d.since)}`
}

function SpotifySkeleton() {
  return (
    <div aria-hidden>
      <SubHead title="On Spotify" />
      <div className="grid animate-pulse gap-5 md:grid-cols-[19rem_minmax(0,1fr)] lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="surface h-[27rem] md:h-[28.625rem]" />
        <div className="surface h-[27.625rem] md:h-[28.625rem]" />
        <div className="surface h-[52.5rem] sm:h-[41.25rem] md:col-span-2 lg:h-[22.5rem]" />
      </div>
    </div>
  )
}

/** Spotify: the current cover, top tracks, then portraits and genres. Renders nothing when Spotify isn't connected. */
export function SpotifyBlock() {
  const { data: track, isPending: trackPending } = useQuery(nowPlayingQuery())
  const { data: top, isPending: topPending } = useQuery(spotifyTopQuery())
  const { data: listening } = useQuery(spotifyListeningQuery())
  // Wait for both, so the block arrives whole instead of growing under the reader.
  if (trackPending || topPending) return <SpotifySkeleton />
  if (!track && !top) return null

  const time = listening ? listeningLine(listening) : null
  const tracks = top?.tracks ?? []
  const artists = top?.artists ?? []
  const genres = top?.genres ?? []

  return (
    <div className="offscreen [--h:1780px] [--h-md:900px]">
      <SubHead title="On Spotify">{time ? <p className="type-meta">{time}</p> : null}</SubHead>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <div className={cn('grid grid-cols-[minmax(0,1fr)] items-stretch gap-5', track && tracks.length && 'md:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]')}>
          {track ? <Playing track={track} /> : null}
          {tracks.length ? <TopTracks tracks={tracks} /> : null}
        </div>
        {artists.length || genres.length ? (
          <div
            className={cn(
              'surface reveal grid grid-cols-[minmax(0,1fr)] gap-10 p-5 md:p-7',
              artists.length && genres.length && 'lg:grid-cols-[minmax(0,1fr)_19rem]',
            )}
          >
            {artists.length ? <TopArtists artists={artists} /> : null}
            {genres.length ? (
              <div className={cn('min-w-0', artists.length && 'border-t border-border pt-8 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10')}>
                <Genres genres={genres} />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}
