// Server-only Spotify helpers (OAuth + now playing). Import from handlers only.
import { CACHE_KEYS, cached } from './cache'
import { env } from './env'
import type { NowPlaying } from '#/lib/types'

export const SPOTIFY_SCOPE = 'user-read-currently-playing user-read-recently-played user-top-read'

interface SpotifyRow {
  id: string
  access_token: string
  refresh_token: string | null
  expires_at: number | null
}

const BACKOFF_KEY = 'v4:spotify:backoff'

/**
 * Every Spotify API call goes through here. A 429 stores Retry-After in KV and every caller (page loads and the
 * cron alike) stays quiet until it passes, so one rate limit never turns into a stream of rejected requests.
 */
export async function spotifyApi(path: string, token: string): Promise<Response> {
  if (await env.BLOG_KV.get(BACKOFF_KEY)) throw new Error('Spotify asked us to slow down; backing off')
  const res = await fetch(`https://api.spotify.com/v1${path}`, { headers: { Authorization: `Bearer ${token}` } })
  if (res.status === 429) {
    const wait = Math.min(Math.max(Number(res.headers.get('retry-after')) || 60, 1), 6 * 3600)
    // KV won't store a TTL under 60 seconds.
    await env.BLOG_KV.put(BACKOFF_KEY, '1', { expirationTtl: Math.max(60, Math.ceil(wait)) })
    throw new Error(`Spotify rate limit: retry in ${wait}s`)
  }
  return res
}

const basic = () => `Basic ${btoa(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`)}`

export function spotifyAuthorizeUrl(redirectUri: string, state: string) {
  const u = new URL('https://accounts.spotify.com/authorize')
  u.searchParams.set('client_id', env.SPOTIFY_CLIENT_ID ?? '')
  u.searchParams.set('response_type', 'code')
  u.searchParams.set('redirect_uri', redirectUri)
  u.searchParams.set('scope', SPOTIFY_SCOPE)
  u.searchParams.set('state', state)
  return u.toString()
}

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: basic(), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  })
  const json = (await res.json()) as {
    access_token?: string
    refresh_token?: string
    expires_in?: number
    error_description?: string
  }
  if (!res.ok || !json.access_token) throw new Error(json.error_description ?? `Spotify token ${res.status}`)
  return json as Required<Pick<typeof json, 'access_token' | 'expires_in'>> & typeof json
}

export async function connectSpotify(code: string, redirectUri: string) {
  const tok = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri })
  const meRes = await fetch('https://api.spotify.com/v1/me', { headers: { Authorization: `Bearer ${tok.access_token}` } })
  if (!meRes.ok) throw new Error(`Spotify /me ${meRes.status}`)
  const me = (await meRes.json()) as { id: string; display_name: string | null; images?: { url: string }[] }
  // Only one Spotify account is shown on the site: connecting again replaces it.
  await env.DB.batch([
    env.DB.prepare("DELETE FROM integrations WHERE provider = 'spotify'"),
    env.DB.prepare(
      `INSERT INTO integrations (id, provider, external_id, login, name, avatar_url, access_token, refresh_token, scope, expires_at, created_at)
       VALUES (?1, 'spotify', ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`,
    ).bind(
      crypto.randomUUID(),
      me.id,
      me.id,
      me.display_name,
      me.images?.[0]?.url ?? null,
      tok.access_token,
      tok.refresh_token ?? null,
      SPOTIFY_SCOPE,
      Date.now() + tok.expires_in * 1000,
      Date.now(),
    ),
  ])
  await Promise.all([env.BLOG_KV.delete(CACHE_KEYS.spotifyNow), env.BLOG_KV.delete(CACHE_KEYS.spotifyTop)])
  return me.display_name ?? me.id
}

export async function spotifyAccessToken(): Promise<string | null> {
  const row = await env.DB.prepare(
    "SELECT id, access_token, refresh_token, expires_at FROM integrations WHERE provider = 'spotify' LIMIT 1",
  ).first<SpotifyRow>()
  if (!row) return null
  if (row.expires_at && row.expires_at > Date.now() + 30_000) return row.access_token
  if (!row.refresh_token) return null
  const tok = await tokenRequest({ grant_type: 'refresh_token', refresh_token: row.refresh_token })
  await env.DB.prepare('UPDATE integrations SET access_token = ?, refresh_token = ?, expires_at = ? WHERE id = ?')
    .bind(tok.access_token, tok.refresh_token ?? row.refresh_token, Date.now() + tok.expires_in * 1000, row.id)
    .run()
  return tok.access_token
}

interface Track {
  name: string
  artists: { name: string }[]
  album: { name?: string; images: { url: string }[] }
  external_urls: { spotify: string }
}

const toNowPlaying = (t: Track, isPlaying: boolean, playedAt: number | null = null): NowPlaying => ({
  isPlaying,
  title: t.name,
  artist: t.artists.map((a) => a.name).join(', '),
  album: t.album.name,
  playedAt,
  url: t.external_urls.spotify,
  image: t.album.images.at(-2)?.url ?? t.album.images.at(-1)?.url ?? null,
})

/** The current track, or the last one played (isPlaying false). Null if Spotify isn't connected. */
export async function fetchNowPlaying(): Promise<NowPlaying | null> {
  if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET) return null
  const track = await cached(CACHE_KEYS.spotifyNow, 20, async (): Promise<(NowPlaying & { checkedAt: number }) | null> => {
    const token = await spotifyAccessToken()
    if (!token) return null
    const now = await spotifyApi('/me/player/currently-playing', token)
    if (now.status === 200) {
      const d = (await now.json()) as { is_playing: boolean; item: Track | null; currently_playing_type?: string }
      if (d.item && d.currently_playing_type === 'track') return { ...toNowPlaying(d.item, d.is_playing), checkedAt: Date.now() }
    } else if (now.status !== 204) {
      throw new Error(`Spotify now-playing ${now.status}`)
    }

    const recent = await spotifyApi('/me/player/recently-played?limit=1', token)
    if (!recent.ok) throw new Error(`Spotify recent ${recent.status}`)
    const r = (await recent.json()) as { items: { track: Track; played_at?: string }[] }
    const last = r.items[0]
    return last ? { ...toNowPlaying(last.track, false, last.played_at ? Date.parse(last.played_at) : null), checkedAt: Date.now() } : null
  })
  if (!track) return null
  const { checkedAt, ...rest } = track
  // The cache can hand back an old answer while it refreshes: don't claim a track is still playing on the strength of it.
  return rest.isPlaying && !(Date.now() - checkedAt < 5 * 60_000) ? { ...rest, isPlaying: false } : rest
}
