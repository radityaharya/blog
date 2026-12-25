// Server-only. Spotify's Web API has no "total listening time", so a cron logs recently-played into D1 and the
// totals are summed from there. Anything older comes from Spotify's own exports (see lib/spotify-history.ts).
import { CACHE_KEYS, cached } from './cache'
import { env } from './env'
import { spotifyAccessToken, spotifyApi } from './spotify'
import type { ListeningPeriod, SpotifyListening } from '#/lib/types'

const CURSOR_KEY = 'v4:spotify:cursor'
const DAY = 24 * 60 * 60 * 1000

interface Recent {
  items: {
    played_at: string
    track: { id: string | null; name: string; duration_ms: number; artists: { name: string }[]; album?: { name?: string }; is_local?: boolean }
  }[]
}

/**
 * Fetch plays since the last run and store them. One API call per run (recently-played holds the last 50 and takes an
 * `after` cursor), so at a 20 minute interval this is about 72 calls a day, far below Spotify's limits. Safe to run twice:
 * rows are keyed on (played_at, track_id).
 */
export async function logRecentPlays(): Promise<{ added: number }> {
  if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET) return { added: 0 }
  const token = await spotifyAccessToken()
  if (!token) return { added: 0 }

  const last = await env.DB.prepare('SELECT MAX(played_at) AS at FROM spotify_plays').first<number>('at')
  const cursor = Number(await env.BLOG_KV.get(CURSOR_KEY)) || last || 0
  const res = await spotifyApi(`/me/player/recently-played?limit=50${cursor ? `&after=${cursor}` : ''}`, token)
  // 401/403: connected before the recently-played scope existed. Nothing to log until Spotify is reconnected.
  if (res.status === 401 || res.status === 403) return { added: 0 }
  if (!res.ok) throw new Error(`Spotify recently-played ${res.status}`)

  const plays = ((await res.json()) as Recent).items
    .filter((i) => i.track.id && !i.track.is_local)
    .map((i) => ({ at: Date.parse(i.played_at), track: i.track }))
    .filter((p) => p.at > cursor)
    .sort((a, b) => a.at - b.at)
  if (!plays.length) return { added: 0 }

  // played_at is when a track ended, so the gap to the previous one is how long this one was actually heard.
  // A skipped track has a gap shorter than its length; a pause makes the gap longer, so cap at the length.
  let prev = last
  const rows = plays.map((p) => {
    const gap = prev ? p.at - prev : Infinity
    prev = p.at
    const listened = Math.max(Math.min(p.track.duration_ms, gap), Math.min(p.track.duration_ms, 30_000))
    return env.DB.prepare(
      'INSERT OR IGNORE INTO spotify_plays (played_at, track_id, title, artist, artists, album, duration_ms, listened_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(
      p.at,
      p.track.id,
      p.track.name,
      p.track.artists[0]?.name ?? '',
      p.track.artists.map((a) => a.name).join(', '),
      p.track.album?.name ?? null,
      p.track.duration_ms,
      Math.round(listened),
    )
  })
  await env.DB.batch(rows)
  await env.BLOG_KV.put(CURSOR_KEY, String(plays.at(-1)!.at))
  return { added: rows.length }
}

/** Jakarta has no daylight saving, so its days and months are a fixed shift from UTC. */
const ZONE = 7 * 60 * 60 * 1000
const local = (format: string) => `strftime('${format}', (played_at + ${ZONE}) / 1000, 'unixepoch')`
const MONTHS = 12

interface Top {
  month: string
  artist: string
  title: string
  ms: number
  plays: number
}

/** The best row of each month plus one for everything, under the month 'all'. One pass over the log. */
const topSql = (by: string, order: string) => `
  WITH g AS MATERIALIZED (
    SELECT ${local('%Y-%m')} AS month, artist, title, SUM(listened_ms) AS ms, COUNT(*) AS plays
    FROM spotify_plays WHERE artist != '' GROUP BY month, ${by}
  ), t AS (
    SELECT month, artist, title, ms, plays FROM g WHERE month >= ?1
    UNION ALL
    SELECT 'all', artist, title, SUM(ms), SUM(plays) FROM g GROUP BY ${by}
  )
  SELECT month, artist, title, ms, plays
  FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY month ORDER BY ${order}) AS n FROM t) WHERE n = 1`

export async function listeningStats(): Promise<SpotifyListening | null> {
  const today = new Date(Date.now() + ZONE).toISOString().slice(0, 10)
  const first = new Date(`${today.slice(0, 7)}-01`)
  first.setUTCMonth(first.getUTCMonth() - (MONTHS - 1))
  const from = first.toISOString().slice(0, 7)

  const [dayRows, artistRows, trackRows] = await env.DB.batch([
    env.DB.prepare(`SELECT ${local('%Y-%m-%d')} AS day, SUM(listened_ms) AS ms, COUNT(*) AS plays FROM spotify_plays GROUP BY day ORDER BY day`),
    env.DB.prepare(topSql('artist', 'ms DESC')).bind(from),
    env.DB.prepare(topSql('artist, title', 'plays DESC, ms DESC')).bind(from),
  ])
  const days = dayRows!.results as { day: string; ms: number; plays: number }[]
  if (!days.length) return null
  const artists = new Map((artistRows!.results as Top[]).map((r) => [r.month, r]))
  const tracks = new Map((trackRows!.results as Top[]).map((r) => [r.month, r]))

  const since = days[0]!.day
  const period = (key: string, rows: typeof days, start: string, end: string): ListeningPeriod => {
    const artist = artists.get(key)
    const track = tracks.get(key)
    return {
      ms: rows.reduce((n, d) => n + d.ms, 0),
      plays: rows.reduce((n, d) => n + d.plays, 0),
      days: Math.round((Date.parse(end) - Date.parse(start)) / DAY) + 1,
      artist: artist ? { name: artist.artist, ms: artist.ms } : null,
      track: track ? { title: track.title, artist: track.artist, plays: track.plays } : null,
      busiest: rows.reduce<ListeningPeriod['busiest']>((top, d) => (d.ms > (top?.ms ?? 0) ? { day: d.day, ms: d.ms } : top), null),
    }
  }

  const months: SpotifyListening['months'] = []
  for (const d = new Date(first); d.toISOString().slice(0, 7) <= today.slice(0, 7); d.setUTCMonth(d.getUTCMonth() + 1)) {
    const month = d.toISOString().slice(0, 7)
    if (month < since.slice(0, 7)) continue
    const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10)
    const rows = days.filter((r) => r.day.startsWith(month))
    months.push({ month, ...period(month, rows, since > `${month}-01` ? since : `${month}-01`, end < today ? end : today) })
  }
  return { since, all: period('all', days, since, today), months }
}

/** For the public site. Each refresh reads the whole log three times, so twice a day stays far inside D1's free reads. */
export const fetchListening = () => cached(CACHE_KEYS.spotifyListening, 60 * 60 * 12, listeningStats)
