import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { adminOnly } from '../auth'
import { CACHE_KEYS } from '../cache'
import { env } from '../env'
import { fetchGithubStats, fetchRepos, githubAccounts } from '../github'
import { fetchNowPlaying } from '../spotify'
import { fetchSpotifyTop } from '../spotify-top'
import { fetchListening } from '../spotify-plays'
import type { GithubRepo, GithubStats, IntegrationAccount, IntegrationsState, NowPlaying, SpotifyListening, SpotifyTop } from '#/lib/types'

export const getGithubStats = createServerFn({ method: 'GET' }).handler(async (): Promise<GithubStats | null> => {
  try {
    return await fetchGithubStats()
  } catch {
    return null
  }
})

/** Public non-fork repos across connected accounts. Feeds the admin project picker. */
export const listRepos = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .handler(async () => (await fetchRepos().catch(() => [] as GithubRepo[])).filter((r) => !r.isFork))

export const getNowPlaying = createServerFn({ method: 'GET' }).handler(async (): Promise<NowPlaying | null> => {
  try {
    return await fetchNowPlaying()
  } catch {
    return null
  }
})

export const getSpotifyTop = createServerFn({ method: 'GET' }).handler(async (): Promise<SpotifyTop | null> => {
  try {
    return await fetchSpotifyTop()
  } catch {
    return null
  }
})

export const getSpotifyListening = createServerFn({ method: 'GET' }).handler(async (): Promise<SpotifyListening | null> => {
  try {
    return await fetchListening()
  } catch {
    return null
  }
})

interface IntegrationRow {
  id: string
  provider: 'github' | 'spotify'
  login: string
  name: string | null
  avatar_url: string | null
  created_at: number
  hidden: number
}

const toAccount = (r: IntegrationRow): IntegrationAccount => ({
  hidden: !!r.hidden,
  id: r.id,
  provider: r.provider,
  login: r.login,
  name: r.name,
  avatarUrl: r.avatar_url,
  connectedAt: r.created_at,
})

export async function integrationsState(): Promise<IntegrationsState> {
  const { results } = await env.DB.prepare(
    'SELECT id, provider, login, name, avatar_url, created_at, hidden FROM integrations ORDER BY created_at',
  ).all<IntegrationRow>()
  const accounts = results.map(toAccount)
  const github = accounts.filter((a) => a.provider === 'github')
  return {
    github: {
      configured: !!(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
      accounts: github,
      usingEnvToken: !github.length && (await githubAccounts()).length > 0,
    },
    spotify: {
      configured: !!(env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET),
      account: accounts.find((a) => a.provider === 'spotify') ?? null,
    },
  }
}

export async function clearIntegrationCache() {
  await Promise.all(Object.values(CACHE_KEYS).map((k) => env.BLOG_KV.delete(k)))
  return { ok: true }
}

export const adminIntegrations = createServerFn({ method: 'GET' }).middleware([adminOnly]).handler(integrationsState)

export const adminDisconnectIntegration = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    await env.DB.prepare('DELETE FROM integrations WHERE id = ?').bind(data.id).run()
    await Promise.all(Object.values(CACHE_KEYS).map((k) => env.BLOG_KV.delete(k)))
    return { ok: true }
  })

export const adminSetAccountHidden = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ id: z.string().min(1), hidden: z.boolean() }))
  .handler(async ({ data }) => {
    await env.DB.prepare("UPDATE integrations SET hidden = ? WHERE id = ? AND provider = 'github'")
      .bind(data.hidden ? 1 : 0, data.id)
      .run()
    await Promise.all(Object.values(CACHE_KEYS).map((k) => env.BLOG_KV.delete(k)))
    return { ok: true }
  })

export const adminRefreshIntegrations = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .handler(async () => {
    await Promise.all(Object.values(CACHE_KEYS).map((k) => env.BLOG_KV.delete(k)))
    return { ok: true }
  })
