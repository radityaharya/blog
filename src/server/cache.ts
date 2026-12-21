import { env } from './env'

/** KV-cached fetch with stale fallback: never blocks a page on a third party being slow or down. */
export async function cached<T>(key: string, ttlSec: number, fetcher: () => Promise<T>): Promise<T> {
  const hit = await env.BLOG_KV.get<{ at: number; data: T }>(key, 'json')
  if (hit && Date.now() - hit.at < ttlSec * 1000) return hit.data
  try {
    const data = await fetcher()
    await env.BLOG_KV.put(key, JSON.stringify({ at: Date.now(), data }), { expirationTtl: 60 * 60 * 24 * 7 })
    return data
  } catch (err) {
    if (hit) return hit.data
    throw err
  }
}

export const CACHE_KEYS = {
  ghStats: 'v4:gh:stats:1',
  ghRepos: 'v4:gh:repos:3',
  spotifyNow: 'v4:spotify:now',
  spotifyTop: 'v4:spotify:top:1',
  spotifyToken: 'v4:spotify:token',
  spotifyListening: 'v4:spotify:listening:1',
} as const
