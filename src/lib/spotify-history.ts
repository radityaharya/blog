/** Reads the two history exports Spotify offers (Account, Privacy). Shared by the admin importer and one-off scripts. */

export interface HistoryPlay {
  /** When the play ended, epoch ms. */
  ts: number
  /** Milliseconds heard. */
  ms: number
  id: string
  title: string
  artist: string
  album: string | null
}

/** full: "Extended streaming history", everything since the account began. year: "Account data", the last twelve months. */
export type HistoryKind = 'full' | 'year'

interface FullRow {
  ts?: string
  ms_played?: number
  spotify_track_uri?: string | null
  master_metadata_track_name?: string | null
  master_metadata_album_artist_name?: string | null
  master_metadata_album_album_name?: string | null
}
interface YearRow {
  /** UTC, to the minute: `2026-12-21 04:39`. */
  endTime?: string
  artistName?: string
  trackName?: string
  msPlayed?: number
}

const MINUTE = 60_000
/** Spotify counts a play from 30 seconds, so skips are left out. */
const MIN_MS = 30_000

/** One export file. Podcasts, video and skips are dropped. Null when it is not a history file. */
export function parseHistory(rows: unknown): { kind: HistoryKind; plays: HistoryPlay[] } | null {
  if (!Array.isArray(rows)) return null
  const first = rows[0] as (FullRow & YearRow) | undefined
  if (first && 'ms_played' in first) {
    const plays = (rows as FullRow[]).flatMap((r) => {
      const id = r.spotify_track_uri?.split(':').at(-1)
      if (!id || !r.ts || !r.master_metadata_track_name || (r.ms_played ?? 0) < MIN_MS) return []
      return {
        ts: Date.parse(r.ts),
        ms: r.ms_played!,
        id,
        title: r.master_metadata_track_name,
        artist: r.master_metadata_album_artist_name ?? '',
        album: r.master_metadata_album_album_name ?? null,
      }
    })
    return { kind: 'full', plays }
  }
  if (first && 'endTime' in first && 'msPlayed' in first) {
    const plays = (rows as YearRow[]).flatMap((r) => {
      if (!r.endTime || !r.trackName || (r.msPlayed ?? 0) < MIN_MS) return []
      const artist = r.artistName ?? ''
      // This export has no track ids, so the name stands in for one.
      return { ts: Date.parse(`${r.endTime.replace(' ', 'T')}:00Z`), ms: r.msPlayed!, id: `${artist}: ${r.trackName}`.slice(0, 200), title: r.trackName, artist, album: null }
    })
    return { kind: 'year', plays }
  }
  return null
}

/** What the log already holds from better sources. */
export interface LoggedRange {
  firstApi: number | null
  fullFrom: number | null
  fullTo: number | null
}

/**
 * The plays worth adding, oldest first. Each source stops where a more exact one starts, so nothing is counted twice:
 * the cron's own rows win, then the full history, then the yearly export.
 */
export function newPlays(kind: HistoryKind, plays: HistoryPlay[], { firstApi, fullFrom, fullTo }: LoggedRange) {
  const floor = (ms: number) => Math.floor(ms / MINUTE) * MINUTE
  const end = firstApi === null ? Infinity : floor(firstApi)
  const covered = (ts: number) => kind === 'year' && fullFrom !== null && fullTo !== null && ts >= floor(fullFrom) && ts <= fullTo
  return plays.filter((p) => p.ts < end && !covered(p.ts)).sort((a, b) => a.ts - b.ts)
}
