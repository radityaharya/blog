// Server-only. Spotify's Web API has no "total listening time", so a cron logs recently-played into D1 and the
// totals are summed from there. They start counting from the first run: there is no way to backfill.
import { CACHE_KEYS, cached } from './cache'
import { env } from './env'
import { spotifyAccessToken, spotifyApi } from './spotify'
import type { SpotifyListening } from '#/lib/types'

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
      'INSERT OR IGNORE INTO spotify_plays (played_at, track_id, title, artists, album, duration_ms, listened_ms) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).bind(
      p.at,
      p.track.id,
      p.track.name,
      p.track.artists.map((a) => a.name).join(', '),
      p.track.album?.name ?? null,
      p.track.duration_ms,
      Math.round(listened),
    )
  })
  await env.DB.batch(rows)
  await env.BLOG_KV.put(CURSOR_KEY, String(plays.at(-1)!.at))
  await env.BLOG_KV.delete(CACHE_KEYS.spotifyListening)
  return { added: rows.length }
}

export async function listeningStats(): Promise<SpotifyListening | null> {
  const now = Date.now()
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS plays, MIN(played_at) AS since, COALESCE(SUM(listened_ms), 0) AS total,
            COALESCE(SUM(CASE WHEN played_at > ?1 THEN listened_ms END), 0) AS week,
            COALESCE(SUM(CASE WHEN played_at > ?2 THEN listened_ms END), 0) AS month
     FROM spotify_plays`,
  )
    .bind(now - 7 * DAY, now - 30 * DAY)
    .first<{ plays: number; since: number | null; total: number; week: number; month: number }>()
  if (!row?.plays || !row.since) return null
  return { weekMs: row.week, monthMs: row.month, totalMs: row.total, plays: row.plays, since: row.since }
}

/** For the public site: the sums change at most every 20 minutes, so a short KV cache keeps D1 reads to a handful a day. */
export const fetchListening = () => cached(CACHE_KEYS.spotifyListening, 60 * 30, listeningStats)
