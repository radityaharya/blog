// Server-only GitHub helpers. Not a server-fn module: import from handlers only.
import { CACHE_KEYS, cached } from './cache'
import { env } from './env'
import type { GithubRepo, GithubStats } from '#/lib/types'

export interface GithubAccount {
  id: string
  login: string
  name: string | null
  avatarUrl: string | null
  token: string
  /** Not named on the public site. Its numbers still count. */
  hidden: boolean
}

/** Connected accounts, or the legacy personal token while nothing has been connected yet. */
export async function githubAccounts(): Promise<GithubAccount[]> {
  const { results } = await env.DB.prepare(
    "SELECT id, login, name, avatar_url, access_token, hidden FROM integrations WHERE provider = 'github' ORDER BY created_at",
  ).all<{ id: string; login: string; name: string | null; avatar_url: string | null; access_token: string; hidden: number }>()
  if (results.length)
    return results.map((r) => ({
      id: r.id,
      login: r.login,
      name: r.name,
      avatarUrl: r.avatar_url,
      token: r.access_token,
      hidden: !!r.hidden,
    }))
  if (env.GITHUB_ACCESS_TOKEN)
    return [
      {
        id: 'env',
        login: env.GITHUB_USERNAME,
        name: null,
        avatarUrl: null,
        token: env.GITHUB_ACCESS_TOKEN,
        hidden: false,
      },
    ]
  return []
}

async function gql<T>(token: string, query: string, variables: Record<string, unknown> = {}): Promise<T> {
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

interface AccountStats {
  commits: number
  pullRequests: number
  issues: number
  reviews: number
  repos: number
  stars: number
  followers: number
  days: { date: string; count: number }[]
  languages: { name: string; color: string | null; size: number }[]
}

async function accountStats(token: string): Promise<AccountStats> {
  const data = await gql<{
    viewer: {
      followers: { totalCount: number }
      contributionsCollection: {
        totalCommitContributions: number
        totalPullRequestContributions: number
        totalIssueContributions: number
        totalPullRequestReviewContributions: number
        contributionCalendar: { weeks: { contributionDays: { date: string; contributionCount: number }[] }[] }
      }
      repositories: {
        totalCount: number
        nodes: {
          stargazerCount: number
          languages: { edges: { size: number; node: { name: string; color: string | null } }[] }
        }[]
      }
    }
  }>(
    token,
    `query { viewer {
      followers { totalCount }
      contributionsCollection {
        totalCommitContributions totalPullRequestContributions totalIssueContributions totalPullRequestReviewContributions
        contributionCalendar { weeks { contributionDays { date contributionCount } } }
      }
      repositories(first: 100, ownerAffiliations: OWNER, isFork: false, orderBy: {field: PUSHED_AT, direction: DESC}) {
        totalCount
        nodes { stargazerCount languages(first: 8, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name color } } } }
      }
    } }`,
  )
  const v = data.viewer
  const c = v.contributionsCollection
  const langs = new Map<string, { name: string; color: string | null; size: number }>()
  let stars = 0
  for (const repo of v.repositories.nodes) {
    stars += repo.stargazerCount
    for (const e of repo.languages.edges) {
      const cur = langs.get(e.node.name) ?? { name: e.node.name, color: e.node.color, size: 0 }
      cur.size += e.size
      langs.set(e.node.name, cur)
    }
  }
  return {
    commits: c.totalCommitContributions,
    pullRequests: c.totalPullRequestContributions,
    issues: c.totalIssueContributions,
    reviews: c.totalPullRequestReviewContributions,
    repos: v.repositories.totalCount,
    stars,
    followers: v.followers.totalCount,
    days: c.contributionCalendar.weeks.flatMap((w) =>
      w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount })),
    ),
    languages: [...langs.values()],
  }
}

/** Sums stats across every connected account. */
export async function fetchGithubStats(): Promise<GithubStats | null> {
  return cached(CACHE_KEYS.ghStats, 60 * 60, async () => {
    const accounts = await githubAccounts()
    if (!accounts.length) return null
    const settled = await Promise.allSettled(accounts.map((a) => accountStats(a.token)))
    const ok = settled.flatMap((s, i) => (s.status === 'fulfilled' ? [{ account: accounts[i]!, stats: s.value }] : []))
    if (!ok.length) throw new Error('GitHub: every account failed')

    const days = new Map<string, number>()
    const langs = new Map<string, { name: string; color: string | null; size: number }>()
    const totals = { commits: 0, pullRequests: 0, issues: 0, reviews: 0, repos: 0, stars: 0, followers: 0 }
    for (const { stats } of ok) {
      totals.commits += stats.commits
      totals.pullRequests += stats.pullRequests
      totals.issues += stats.issues
      totals.reviews += stats.reviews
      totals.repos += stats.repos
      totals.stars += stats.stars
      totals.followers += stats.followers
      for (const d of stats.days) days.set(d.date, (days.get(d.date) ?? 0) + d.count)
      for (const l of stats.languages) {
        const cur = langs.get(l.name) ?? { ...l, size: 0 }
        cur.size += l.size
        langs.set(l.name, cur)
      }
    }
    const dayList = [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count }))
    const langList = [...langs.values()].sort((a, b) => b.size - a.size).slice(0, 8)
    const langTotal = langList.reduce((n, l) => n + l.size, 0) || 1
    return {
      accounts: ok.filter(({ account }) => !account.hidden).map(({ account }) => ({ login: account.login, avatarUrl: account.avatarUrl })),
      totals: { ...totals, contributions: dayList.reduce((n, d) => n + d.count, 0) },
      days: dayList,
      languages: langList.map((l) => ({ ...l, share: l.size / langTotal })),
    }
  })
}

/** Repos across every account, used to enrich curated projects (stars, language, topics). */
export async function fetchRepos(): Promise<GithubRepo[]> {
  return cached(CACHE_KEYS.ghRepos, 60 * 60, async () => {
    const accounts = await githubAccounts()
    const lists = await Promise.allSettled(
      accounts.map((a) =>
        gql<{
          viewer: {
            repositories: {
              nodes: {
                name: string
                nameWithOwner: string
                description: string | null
                url: string
                homepageUrl: string | null
                stargazerCount: number
                pushedAt: string
                isFork: boolean
                isArchived: boolean
                isPrivate: boolean
                primaryLanguage: { name: string } | null
                repositoryTopics: { nodes: { topic: { name: string } }[] }
              }[]
            }
          }
        }>(
          a.token,
          `query { viewer { repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC, orderBy: {field: PUSHED_AT, direction: DESC}) {
            nodes { name nameWithOwner description url homepageUrl stargazerCount pushedAt isFork isArchived isPrivate primaryLanguage { name }
              repositoryTopics(first: 8) { nodes { topic { name } } } } } } }`,
        ),
      ),
    )
    return lists.flatMap((l) =>
      l.status === 'fulfilled'
        ? l.value.viewer.repositories.nodes.map((r) => ({
            name: r.name,
            fullName: r.nameWithOwner,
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
        : [],
    )
  })
}

// ───────────────────────────── OAuth ─────────────────────────────

export const GITHUB_SCOPE = 'read:user'

export function githubAuthorizeUrl(redirectUri: string, state: string) {
  const u = new URL('https://github.com/login/oauth/authorize')
  u.searchParams.set('client_id', env.GITHUB_CLIENT_ID ?? '')
  u.searchParams.set('redirect_uri', redirectUri)
  u.searchParams.set('scope', GITHUB_SCOPE)
  u.searchParams.set('state', state)
  // Let the admin pick which account to connect when they're signed into several.
  u.searchParams.set('prompt', 'select_account')
  return u.toString()
}

/** Exchanges the code, then stores (or refreshes) the account. */
export async function connectGithub(code: string, redirectUri: string) {
  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'radityaharya.com' },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: redirectUri,
    }),
  })
  const tok = (await tokenRes.json()) as { access_token?: string; scope?: string; error_description?: string }
  if (!tok.access_token) throw new Error(tok.error_description ?? 'GitHub did not return a token')

  const meRes = await fetch('https://api.github.com/user', {
    headers: { Authorization: `Bearer ${tok.access_token}`, 'User-Agent': 'radityaharya.com' },
  })
  if (!meRes.ok) throw new Error(`GitHub /user ${meRes.status}`)
  const me = (await meRes.json()) as { id: number; login: string; name: string | null; avatar_url: string }

  await env.DB.prepare(
    `INSERT INTO integrations (id, provider, external_id, login, name, avatar_url, access_token, scope, created_at)
     VALUES (?1, 'github', ?2, ?3, ?4, ?5, ?6, ?7, ?8)
     ON CONFLICT (provider, external_id) DO UPDATE SET login = ?3, name = ?4, avatar_url = ?5, access_token = ?6, scope = ?7`,
  )
    .bind(crypto.randomUUID(), String(me.id), me.login, me.name, me.avatar_url, tok.access_token, tok.scope ?? '', Date.now())
    .run()
  await env.BLOG_KV.delete(CACHE_KEYS.ghStats)
  await env.BLOG_KV.delete(CACHE_KEYS.ghRepos)
  return me.login
}
