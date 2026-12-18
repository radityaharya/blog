import { createServerFn } from '@tanstack/react-start'
import { env } from '../env'
import type { GithubActivity, GithubRepo, NowPlaying } from '#/lib/types'

/** KV-cached fetch with stale fallback: never blocks a page on GitHub being slow/down. */
async function cached<T>(key: string, ttlSec: number, fetcher: () => Promise<T>): Promise<T> {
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

async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const token = env.GITHUB_ACCESS_TOKEN
  if (!token) throw new Error('GITHUB_ACCESS_TOKEN not set')
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'radityaharya.com' },
    body: JSON.stringify({ query, variables }),
  })
  if (!res.ok) throw new Error(`GitHub ${res.status}`)
  const json = (await res.json()) as { data: T; errors?: unknown }
  if (json.errors) throw new Error(JSON.stringify(json.errors))
  return json.data
}

export async function fetchRepos(): Promise<GithubRepo[]> {
  return cached('v4:gh:repos:2', 60 * 60, async () => {
    const data = await gql<{
      user: {
        repositories: {
          nodes: {
            name: string
            description: string | null
            url: string
            homepageUrl: string | null
            stargazerCount: number
            pushedAt: string
            isFork: boolean
            isArchived: boolean
            primaryLanguage: { name: string } | null
            repositoryTopics: { nodes: { topic: { name: string } }[] }
          }[]
        }
      }
    }>(
      `query($login: String!) { user(login: $login) { repositories(first: 100, ownerAffiliations: OWNER, orderBy: {field: PUSHED_AT, direction: DESC}) {
        nodes { name description url homepageUrl stargazerCount pushedAt isFork isArchived primaryLanguage { name }
          repositoryTopics(first: 8) { nodes { topic { name } } } } } } }`,
      { login: env.GITHUB_USERNAME },
    )
    return data.user.repositories.nodes.map((r) => ({
      name: r.name,
      description: r.description,
      url: r.url,
      homepage: r.homepageUrl || null,
      stars: r.stargazerCount,
      language: r.primaryLanguage?.name ?? null,
      topics: r.repositoryTopics.nodes.map((n) => n.topic.name),
      pushedAt: r.pushedAt,
      isFork: r.isFork,
      isArchived: r.isArchived,
    }))
  })
}

export const listRepos = createServerFn({ method: 'GET' }).handler(async () =>
  (await fetchRepos().catch(() => [] as GithubRepo[])).filter((r) => !r.isFork),
)

export const getActivity = createServerFn({ method: 'GET' }).handler(async (): Promise<GithubActivity | null> => {
  try {
    return await cached('v4:gh:activity', 60 * 60 * 3, async () => {
      const data = await gql<{
        user: {
          contributionsCollection: {
            contributionCalendar: {
              totalContributions: number
              weeks: { contributionDays: { date: string; contributionCount: number }[] }[]
            }
          }
          repositories: {
            nodes: { languages: { edges: { size: number; node: { name: string; color: string | null } }[] } }[]
          }
        }
      }>(
        `query($login: String!) { user(login: $login) {
          contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } } }
          repositories(first: 40, ownerAffiliations: OWNER, isFork: false, orderBy: {field: PUSHED_AT, direction: DESC}) {
            nodes { languages(first: 6, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name color } } } } } } }`,
        { login: env.GITHUB_USERNAME },
      )
      const cal = data.user.contributionsCollection.contributionCalendar
      const langs = new Map<string, { name: string; color: string | null; size: number }>()
      for (const repo of data.user.repositories.nodes)
        for (const e of repo.languages.edges) {
          const cur = langs.get(e.node.name) ?? { name: e.node.name, color: e.node.color, size: 0 }
          cur.size += e.size
          langs.set(e.node.name, cur)
        }
      return {
        total: cal.totalContributions,
        days: cal.weeks.flatMap((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount }))),
        languages: [...langs.values()].sort((a, b) => b.size - a.size).slice(0, 8),
      }
    })
  } catch {
    return null
  }
})

export const getNowPlaying = createServerFn({ method: 'GET' }).handler(async (): Promise<NowPlaying | null> => {
  try {
    const res = await fetch('https://nowplaying.radityaharya.workers.dev/now-playing', {
      cf: { cacheTtl: 30 },
    } as RequestInit)
    if (!res.ok) return null
    const d = (await res.json()) as {
      is_playing: boolean
      item?: { name: string; artists: { name: string }[]; album: { images: { url: string }[] }; external_urls: { spotify: string } }
    }
    if (!d?.item) return null
    return {
      isPlaying: d.is_playing,
      title: d.item.name,
      artist: d.item.artists.map((a) => a.name).join(', '),
      url: d.item.external_urls.spotify,
      image: d.item.album.images.at(-1)?.url ?? null,
    }
  } catch {
    return null
  }
})
