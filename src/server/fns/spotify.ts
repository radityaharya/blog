import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { adminOnly } from '../auth'
import { CACHE_KEYS } from '../cache'
import { env } from '../env'

export const adminSpotifyStatus = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .handler(async () => {
    const row = await env.DB.prepare('SELECT COUNT(*) AS plays, MIN(played_at) AS since FROM spotify_plays').first<{ plays: number; since: number | null }>()
    return { plays: row?.plays ?? 0, since: row?.since ?? null }
  })

export const adminSyncSpotify = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .handler(async () => {
    const { logRecentPlays } = await import('../spotify-plays')
    return logRecentPlays()
  })

const play = z.object({
  ts: z.number().int().positive().describe('When the play ended, epoch ms.'),
  ms: z.number().int().min(0).max(24 * 3600 * 1000).describe('Milliseconds heard.'),
  id: z.string().min(1).max(200).describe('Track id.'),
  title: z.string().max(300),
  artist: z.string().max(300),
  album: z.string().max(300).nullable(),
})

/** Rows per INSERT: D1 allows 100 bound values per statement and each row uses 8. */
const PER_STATEMENT = 12

export const adminImportSpotifyHistory = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ plays: z.array(play).min(1).max(300) }))
  .handler(async ({ data }) => {
    // The cron's own rows are more exact, so the export only fills in what came before the first of them.
    const firstApi = await env.DB.prepare("SELECT MIN(played_at) AS at FROM spotify_plays WHERE src = 'api'").first<number>('at')
    const rows = data.plays.filter((p) => !firstApi || p.ts < firstApi)
    const statements: D1PreparedStatement[] = []
    for (let i = 0; i < rows.length; i += PER_STATEMENT) {
      const chunk = rows.slice(i, i + PER_STATEMENT)
      statements.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO spotify_plays (played_at, track_id, title, artists, album, duration_ms, listened_ms, src) VALUES ${chunk.map(() => "(?,?,?,?,?,?,?,'import')").join(',')}`,
        ).bind(...chunk.flatMap((p) => [p.ts, p.id, p.title, p.artist, p.album, p.ms, p.ms])),
      )
    }
    if (statements.length) await env.DB.batch(statements)
    await env.BLOG_KV.delete(CACHE_KEYS.spotifyListening)
    return { received: data.plays.length, kept: rows.length }
  })
