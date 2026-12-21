// Server-only: top artists, tracks and genres (needs the user-top-read scope).
import { CACHE_KEYS, cached } from './cache'
import { env } from './env'
import { spotifyAccessToken } from './spotify'
import type { SpotifyTop } from '#/lib/types'

interface Img {
  url: string
  width?: number
}
interface Artist {
  name: string
  genres: string[]
  images: Img[]
  external_urls: { spotify: string }
}
interface Track {
  name: string
  artists: { name: string }[]
  album: { name?: string; images: Img[] }
  external_urls: { spotify: string }
}

/** Spotify lists images largest first: take a mid size, not the 640px original. */
const pick = (images: Img[]) => images.at(-2)?.url ?? images.at(-1)?.url ?? null

/** Top artists and tracks over roughly the last six months. Null when not connected or the scope is missing. */
export async function fetchSpotifyTop(): Promise<SpotifyTop | null> {
  if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET) return null
  return cached(CACHE_KEYS.spotifyTop, 60 * 60 * 6, async () => {
    const token = await spotifyAccessToken()
    if (!token) return null
    const headers = { Authorization: `Bearer ${token}` }
    const get = (kind: 'artists' | 'tracks', limit: number) =>
      fetch(`https://api.spotify.com/v1/me/top/${kind}?time_range=medium_term&limit=${limit}`, { headers })

    const [artistRes, trackRes] = await Promise.all([get('artists', 50), get('tracks', 5)])
    // 401/403: connected before the scope existed. Show nothing until Spotify is reconnected.
    if (artistRes.status === 401 || artistRes.status === 403) return null
    if (!artistRes.ok) throw new Error(`Spotify top artists ${artistRes.status}`)
    if (!trackRes.ok) throw new Error(`Spotify top tracks ${trackRes.status}`)

    const artists = ((await artistRes.json()) as { items: Artist[] }).items
    const tracks = ((await trackRes.json()) as { items: Track[] }).items

    const counts = new Map<string, number>()
    for (const a of artists) for (const g of a.genres) counts.set(g, (counts.get(g) ?? 0) + 1)
    const genres = [...counts]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5)
      .map(([name, count]) => ({ name, count }))

    if (!artists.length && !tracks.length) return null
    return {
      artists: artists.slice(0, 5).map((a) => ({
        name: a.name,
        url: a.external_urls.spotify,
        image: pick(a.images),
        genre: a.genres[0] ?? null,
      })),
      tracks: tracks.map((t) => ({
        title: t.name,
        artist: t.artists.map((a) => a.name).join(', '),
        album: t.album.name,
        url: t.external_urls.spotify,
        image: pick(t.album.images),
      })),
      genres,
      sample: artists.length,
    }
  })
}
