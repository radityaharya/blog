import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { adminOnly } from '../auth'
import { env } from '../env'
import type { VisitRow, VisitStats } from '#/lib/types'

const DAY = 86_400_000

const rangeInput = z.object({
  days: z.number().int().min(1).max(90).default(7),
  bots: z.boolean().default(false),
})

type Count = { label: string | null; n: number }

export async function visitStats(days: number, bots: boolean): Promise<VisitStats> {
  const since = Date.now() - days * DAY
  const botSql = bots ? '' : ' AND bot = 0'
  const where = `at >= ?1${botSql}`
  const top = async (column: string, limit = 8): Promise<Count[]> => {
    const { results } = await env.DB.prepare(
      `SELECT ${column} AS label, COUNT(*) AS n FROM visits WHERE ${where} GROUP BY ${column} ORDER BY n DESC LIMIT ${limit}`,
    )
      .bind(since)
      .all<Count>()
    return results
  }

  const [totals, daily, paths, countries, cities, referrers, browsers, devices, recent, live] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS views, COUNT(DISTINCT ip) AS visitors FROM visits WHERE ${where}`)
      .bind(since)
      .first<{ views: number; visitors: number }>(),
    env.DB.prepare(
      `SELECT CAST(at / ${DAY} AS INTEGER) AS day, COUNT(*) AS n FROM visits WHERE ${where} GROUP BY day ORDER BY day`,
    )
      .bind(since)
      .all<{ day: number; n: number }>(),
    top('path'),
    top('country'),
    top("COALESCE(city, '') || CASE WHEN city IS NOT NULL AND country IS NOT NULL THEN ', ' ELSE '' END || COALESCE(country, '')"),
    top('referrer'),
    top('browser'),
    top('device'),
    env.DB.prepare(`SELECT * FROM visits WHERE ${where} ORDER BY at DESC LIMIT 100`).bind(since).all<VisitRow>(),
    env.DB.prepare(`SELECT COUNT(DISTINCT ip) AS n FROM visits WHERE at >= ?1${botSql}`)
      .bind(Date.now() - 5 * 60_000)
      .first<{ n: number }>(),
  ])

  const byDay = new Map(daily.results.map((r) => [r.day, r.n]))
  const today = Math.floor(Date.now() / DAY)
  const series = Array.from({ length: days }, (_, i) => {
    const day = today - (days - 1 - i)
    return { day: day * DAY, n: byDay.get(day) ?? 0 }
  })

  return {
    days,
    views: totals?.views ?? 0,
    visitors: totals?.visitors ?? 0,
    live: live?.n ?? 0,
    series,
    paths: paths.filter((r) => r.label),
    countries: countries.filter((r) => r.label),
    cities: cities.filter((r) => r.label),
    referrers: referrers.filter((r) => r.label),
    browsers: browsers.filter((r) => r.label),
    devices: devices.filter((r) => r.label),
    recent: recent.results,
  }
}

export const adminVisitStats = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .validator(rangeInput)
  .handler(({ data }) => visitStats(data.days, data.bots))

export const adminClearVisits = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .handler(async () => {
    const res = await env.DB.prepare('DELETE FROM visits').run()
    return { deleted: res.meta.changes ?? 0 }
  })
