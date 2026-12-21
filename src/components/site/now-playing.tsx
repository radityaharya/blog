import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, History } from 'lucide-react'
import { nowPlayingQuery, spotifyListeningQuery, spotifyTopQuery } from '#/lib/queries'
import type { NowPlaying, SpotifyListening, SpotifyTop } from '#/lib/types'
import { cn, timeAgo } from '#/lib/utils'
import { SubHead } from './layout'

const CARD = 'rounded-2xl border border-border bg-card'

function Equalizer({ playing }: { playing: boolean }) {
  return (
    <span className="flex h-3.5 items-end gap-[2px]" aria-hidden>
      {[0, 0.25, 0.5].map((delay) => (
        <span
          key={delay}
          className={cn('block w-[3px] rounded-full bg-foreground', playing ? 'animate-[eq_0.9s_ease-in-out_infinite]' : 'h-1')}
          style={playing ? { animationDelay: `${delay}s` } : undefined}
        />
      ))}
    </span>
  )
}

function Cover({ src, className }: { src: string | null; className?: string }) {
  return src ? (
    <img src={src} alt="" loading="lazy" className={cn('shrink-0 bg-muted object-cover', className)} />
  ) : (
    <span className={cn('shrink-0 bg-muted', className)} />
  )
}

function CardTitle({ children, note }: { children: React.ReactNode; note?: string }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <p className="font-display text-lg leading-none font-bold tracking-[-0.01em]">{children}</p>
      {note ? <p className="font-mono text-[12px] text-muted-foreground">{note}</p> : null}
    </div>
  )
}

function NowPlayingCard({ track }: { track: NowPlaying }) {
  return (
    <a
      href={track.url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(CARD, 'group flex flex-col p-4 no-underline transition-colors hover:bg-muted/50')}
    >
      <div className="relative overflow-hidden rounded-xl">
        <Cover src={track.image} className="aspect-square w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]" />
        <span className="absolute top-3 left-3 flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 font-mono text-[12px] leading-none">
          {track.isPlaying ? <Equalizer playing /> : <History className="size-3.5" strokeWidth={1.75} aria-hidden />}
          {track.isPlaying ? 'Listening now' : 'Last played'}
        </span>
      </div>
      <div className="flex min-w-0 flex-1 items-end justify-between gap-3 px-1 pt-4 pb-1">
        <div className="min-w-0">
          <p className="truncate font-display text-xl leading-tight font-bold tracking-[-0.01em]">{track.title}</p>
          <p className="mt-1 truncate text-[15px] text-muted-foreground">{track.artist}</p>
          <p className="mt-2 truncate font-mono text-[12px] text-muted-foreground" suppressHydrationWarning>
            {[track.album, !track.isPlaying && track.playedAt ? timeAgo(track.playedAt) : null].filter(Boolean).join(' · ')}
          </p>
        </div>
        <ArrowUpRight
          className="mb-1 size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
          strokeWidth={1.75}
          aria-hidden
        />
      </div>
    </a>
  )
}

function TopTracks({ tracks }: { tracks: SpotifyTop['tracks'] }) {
  return (
    <div className={cn(CARD, 'flex flex-col p-5 md:p-6')}>
      <CardTitle>Top tracks</CardTitle>
      <ol className="reveal-stagger flex flex-1 flex-col justify-between">
        {tracks.map((t, i) => (
          <li key={t.url} className="flex-1 border-t border-border first:border-t-0">
            <a
              href={t.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group -mx-2 flex h-full items-center gap-4 rounded-xl px-2 py-3 no-underline transition-colors hover:bg-muted/60"
            >
              <span className="w-5 shrink-0 text-center font-display text-xl leading-none font-bold text-muted-foreground tabular-nums transition-colors group-hover:text-foreground">
                {i + 1}
              </span>
              <Cover src={t.image} className="size-12 rounded-lg" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">{t.title}</span>
                <span className="block truncate text-[13px] text-muted-foreground">{t.artist}</span>
              </span>
              {t.album ? <span className="hidden max-w-[10rem] truncate font-mono text-[12px] text-muted-foreground xl:block">{t.album}</span> : null}
            </a>
          </li>
        ))}
      </ol>
    </div>
  )
}

function TopArtists({ artists }: { artists: SpotifyTop['artists'] }) {
  return (
    <div>
      <CardTitle>Top artists</CardTitle>
      <ul className="reveal-stagger grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-5">
        {artists.map((a, i) => (
          <li key={a.url} className="min-w-0">
            <a href={a.url} target="_blank" rel="noopener noreferrer" className="group block no-underline">
              <span className="relative block">
                <Cover
                  src={a.image}
                  className="aspect-square w-full rounded-full border border-border transition-transform duration-300 group-hover:scale-[1.04]"
                />
                <span className="absolute -top-1 -left-1 grid size-6 place-items-center rounded-full border border-border bg-card font-mono text-[11px] leading-none tabular-nums">
                  {i + 1}
                </span>
              </span>
              <span className="mt-3 block truncate text-[14px] font-medium group-hover:underline">{a.name}</span>
              {a.genre ? <span className="block truncate text-[12px] text-muted-foreground">{a.genre}</span> : null}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Genres({ genres, sample }: { genres: SpotifyTop['genres']; sample?: number }) {
  const rows = genres.slice(0, 5)
  const max = Math.max(1, ...rows.map((g) => g.count))
  return (
    <div>
      <CardTitle note={sample ? `of ${sample} artists` : undefined}>Genres</CardTitle>
      <ul className="space-y-3.5">
        {rows.map((g, i) => (
          <li key={g.name} className="text-sm">
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <span className="truncate">{g.name}</span>
              <span className="font-mono text-[12px] text-muted-foreground tabular-nums">{g.count}</span>
            </div>
            <span className="block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
              <span
                className={cn('reveal-grow block h-full rounded-full', i === 0 ? 'bg-[var(--brand-text)]' : 'bg-foreground')}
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
  return h >= 10 ? `${h}h` : `${h}h ${min % 60}m`
}

function Listening({ data }: { data: SpotifyListening }) {
  const since = new Date(data.since).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })
  const rows: [string, number][] = [
    ['Past 7 days', data.weekMs],
    ['Past 30 days', data.monthMs],
    ['All time so far', data.totalMs],
  ]
  return (
    <div className={cn(CARD, 'p-5 md:p-6')}>
      <CardTitle note={`${data.plays.toLocaleString('en')} ${data.plays === 1 ? 'play' : 'plays'} since ${since}`}>Time listening</CardTitle>
      <dl className="grid grid-cols-3 gap-4">
        {rows.map(([label, ms]) => (
          <div key={label} className="min-w-0">
            <dd className="font-display text-3xl leading-none font-bold tracking-[-0.02em] tabular-nums md:text-4xl">{duration(ms)}</dd>
            <dt className="mt-2 text-[13px] text-muted-foreground">{label}</dt>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** Spotify: what's playing, plus top tracks, artists and genres. Renders nothing when Spotify isn't connected. */
export function SpotifyBlock() {
  const { data: track } = useQuery(nowPlayingQuery())
  const { data: top } = useQuery(spotifyTopQuery())
  const { data: listening } = useQuery(spotifyListeningQuery())
  if (!track && !top) return null

  return (
    <div>
      <SubHead title="On Spotify">
        {top ? <p className="font-mono text-[13px] text-muted-foreground">Last six months</p> : null}
      </SubHead>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <div className={cn('grid grid-cols-[minmax(0,1fr)] items-stretch gap-5', track && top?.tracks.length && 'lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]')}>
          {track ? <NowPlayingCard track={track} /> : null}
          {top?.tracks.length ? <TopTracks tracks={top.tracks} /> : null}
        </div>
        {listening ? <Listening data={listening} /> : null}
        {top && (top.artists.length || top.genres.length) ? (
          <div
            className={cn(
              CARD,
              'grid grid-cols-[minmax(0,1fr)] gap-8 p-5 md:p-6',
              top.artists.length && top.genres.length && 'lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-10',
            )}
          >
            {top.artists.length ? <TopArtists artists={top.artists} /> : null}
            {top.genres.length ? (
              <div className="border-t border-border pt-8 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
                <Genres genres={top.genres} sample={top.sample} />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}
