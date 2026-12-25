import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { adminOnly } from '../auth'
import { CACHE_KEYS } from '../cache'
import { env } from '../env'
import type { LoggedRange } from '#/lib/spotify-history'

export const adminSpotifyStatus = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .handler(async () => {
    const row = await env.DB.prepare(
      `SELECT COUNT(*) AS plays, MIN(played_at) AS since,
              MIN(CASE WHEN src = 'api' THEN played_at END) AS firstApi,
              MIN(CASE WHEN src = 'import' THEN played_at END) AS fullFrom,
              MAX(CASE WHEN src = 'import' THEN played_at END) AS fullTo
       FROM spotify_plays`,
    ).first<{ plays: number; since: number | null } & LoggedRange>()
    return row ?? { plays: 0, since: null, firstApi: null, fullFrom: null, fullTo: null }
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

/** Rows per INSERT: D1 allows 100 bound values per statement and each row uses 9. */
const PER_STATEMENT = 11
const MINUTE = 60_000

/** One batch of an export, oldest first. The browser has already left out what the log knows better (see `newPlays`). */
export const adminImportSpotifyHistory = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ kind: z.enum(['full', 'year']), plays: z.array(play).min(1).max(300), last: z.boolean() }))
  .handler(async ({ data: { kind, plays, last } }) => {
    const src = kind === 'full' ? 'import' : 'year'
    const statements: D1PreparedStatement[] = []
    if (kind === 'full') {
      // The full history replaces the yearly export, a batch at a time. The export's times are cut to the minute.
      const from = Math.floor(plays[0]!.ts / MINUTE) * MINUTE
      statements.push(env.DB.prepare("DELETE FROM spotify_plays WHERE played_at BETWEEN ? AND ? AND src = 'year'").bind(from, plays.at(-1)!.ts))
    }
    for (let i = 0; i < plays.length; i += PER_STATEMENT) {
      const chunk = plays.slice(i, i + PER_STATEMENT)
      statements.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO spotify_plays (played_at, track_id, title, artist, artists, album, duration_ms, listened_ms, src) VALUES ${chunk.map(() => '(?,?,?,?,?,?,?,?,?)').join(',')}`,
        ).bind(...chunk.flatMap((p) => [p.ts, p.id, p.title, p.artist, p.artist, p.album, p.ms, p.ms, src])),
      )
    }
    const results = await env.DB.batch(statements)
    if (last) await env.BLOG_KV.delete(CACHE_KEYS.spotifyListening)
    // Plays that were already there are ignored, and the clean-up above is not an addition.
    return { added: results.slice(kind === 'full' ? 1 : 0).reduce((n, r) => n + r.meta.changes, 0) }
  })
