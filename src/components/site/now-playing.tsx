import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight } from 'lucide-react'
import { nowPlayingQuery, spotifyTopQuery } from '#/lib/queries'
import type { NowPlaying, SpotifyTop } from '#/lib/types'
import { cn } from '#/lib/utils'
import { SubHead } from './layout'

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

function NowPlayingCard({ track }: { track: NowPlaying }) {
  return (
    <a
      href={track.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 no-underline transition-colors hover:bg-muted/50"
    >
      <Cover src={track.image} className="aspect-square w-full rounded-xl" />
      <div className="min-w-0">
        <p className="flex items-center gap-2 font-mono text-[13px] text-muted-foreground">
          <Equalizer playing={track.isPlaying} />
          {track.isPlaying ? 'Listening now' : 'Last played'}
        </p>
        <p className="mt-2 truncate font-display text-xl leading-tight font-bold tracking-[-0.01em]">{track.title}</p>
        <p className="mt-1 flex items-center justify-between gap-3 text-[15px] text-muted-foreground">
          <span className="truncate">{track.artist}</span>
          <ArrowUpRight
            className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            strokeWidth={1.75}
            aria-hidden
          />
        </p>
      </div>
    </a>
  )
}

function TopArtists({ artists }: { artists: SpotifyTop['artists'] }) {
  return (
    <div>
      <p className="mb-4 text-sm font-semibold">Top artists</p>
      <ul className="grid grid-cols-3 gap-x-4 gap-y-5 sm:grid-cols-6">
        {artists.map((a) => (
          <li key={a.url} className="min-w-0">
            <a href={a.url} target="_blank" rel="noopener noreferrer" className="group block text-center no-underline">
              <Cover
                src={a.image}
                className="mx-auto aspect-square w-full rounded-full border border-border transition-transform group-hover:scale-[1.03]"
              />
              <span className="mt-2.5 block truncate text-[13px] font-medium">{a.name}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

function TopTracks({ tracks }: { tracks: SpotifyTop['tracks'] }) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">Top tracks</p>
      <ol>
        {tracks.map((t, i) => (
          <li key={t.url} className="border-t border-border first:border-t-0">
            <a
              href={t.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-3 py-2.5 no-underline"
            >
              <span className="w-4 shrink-0 font-mono text-[13px] text-muted-foreground tabular-nums">{i + 1}</span>
              <Cover src={t.image} className="size-10 rounded-md" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium group-hover:underline">{t.title}</span>
                <span className="block truncate text-[13px] text-muted-foreground">{t.artist}</span>
              </span>
            </a>
          </li>
        ))}
      </ol>
    </div>
  )
}

function Genres({ genres }: { genres: SpotifyTop['genres'] }) {
  const max = Math.max(1, ...genres.map((g) => g.count))
  return (
    <div>
      <p className="mb-4 text-sm font-semibold">Genres</p>
      <ul className="space-y-2.5">
        {genres.slice(0, 6).map((g) => (
          <li key={g.name} className="grid grid-cols-[minmax(0,7.5rem)_1fr] items-center gap-3 text-sm sm:grid-cols-[minmax(0,9rem)_1fr]">
            <span className="truncate">{g.name}</span>
            <span className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
              <span className="reveal-grow block h-full rounded-full bg-foreground" style={{ width: `${(g.count / max) * 100}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Spotify: what's playing, plus top artists, tracks and genres. Renders nothing when Spotify isn't connected. */
export function SpotifyBlock() {
  const { data: track } = useQuery(nowPlayingQuery())
  const { data: top } = useQuery(spotifyTopQuery())
  if (!track && !top) return null

  return (
    <div>
      <SubHead title="On Spotify">
        <p className="font-mono text-[13px] text-muted-foreground">Last six months</p>
      </SubHead>
      <div className={cn('grid gap-5', track && top && 'lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]')}>
        {track ? <NowPlayingCard track={track} /> : null}
        {top ? (
          <div className="grid gap-8 rounded-2xl border border-border bg-card p-5 md:p-6">
            {top.artists.length ? <TopArtists artists={top.artists} /> : null}
            <div className="grid gap-8 border-t border-border pt-8 md:grid-cols-2">
              {top.tracks.length ? <TopTracks tracks={top.tracks} /> : null}
              {top.genres.length ? <Genres genres={top.genres} /> : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
