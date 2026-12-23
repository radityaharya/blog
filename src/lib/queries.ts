import { queryOptions } from '@tanstack/react-query'
import {
  adminGetPost,
  adminGetRevision,
  adminListPosts,
  adminListRevisions,
  getPost,
  listPosts,
  listTags,
} from '#/server/fns/posts'
import {
  adminDashboard,
  adminGetPage,
  adminListMedia,
  adminListPages,
  adminListProjects,
  getAbout,
  adminGetAbout,
  getPage,
  getProject,
  getSettings,
  listNavPages,
  listProjects,
} from '#/server/fns/site'
import { adminAiUsage, getAiUsage } from '#/server/fns/ai-usage'
import { adminAskState, getAskEnabled } from '#/server/fns/ask'
import { adminMcpState } from '#/server/fns/mcp'
import { adminVisitStats } from '#/server/fns/visits'
import type { MailOnly, MailSort } from '#/lib/mail'
import { adminMailCounts, adminMailList, adminMailSettings, adminMailThread } from '#/server/fns/mail'
import { adminListSubmissions, adminNotifyState, getTurnstileKey } from '#/server/fns/forms'
import { adminListPasskeys } from '#/server/fns/passkeys'
import { adminSpotifyStatus } from '#/server/fns/spotify'
import { adminIntegrations, getGithubStats, getNowPlaying, getSpotifyListening, getSpotifyTop, listRepos } from '#/server/fns/github'
import { getAuthState } from '#/server/auth'

/**
 * Single source of truth for query keys + fetchers.
 * Route loaders call `queryClient.ensureQueryData(x())` (or prefetchQuery for
 * non-critical data), components call `useSuspenseQuery(x())` / `useQuery(x())`.
 * SSR results dehydrate straight into the client cache, so navigation is instant.
 *
 * Invalidation: public content lives under ['content'], CMS lists under ['admin'].
 * After any CMS mutation: invalidate both `qk.admin` and `qk.content`.
 */
export const qk = {
  content: ['content'] as const,
  admin: ['admin'] as const,
}

const MIN = 60_000

// ───────────── public ─────────────
export const settingsQuery = () =>
  queryOptions({ queryKey: [...qk.content, 'settings'], queryFn: () => getSettings(), staleTime: 10 * MIN })

export const turnstileQuery = () =>
  queryOptions({ queryKey: [...qk.content, 'turnstile'], queryFn: () => getTurnstileKey(), staleTime: 60 * MIN })

export const navPagesQuery = () =>
  queryOptions({ queryKey: [...qk.content, 'nav'], queryFn: () => listNavPages(), staleTime: 10 * MIN })

export const postsQuery = (params: { tag?: string; q?: string } = {}) =>
  queryOptions({
    queryKey: [...qk.content, 'posts', params],
    queryFn: () => listPosts({ data: params }),
  })

export const tagsQuery = () =>
  queryOptions({ queryKey: [...qk.content, 'tags'], queryFn: () => listTags(), staleTime: 5 * MIN })

export const postQuery = (slug: string, preview = false) =>
  queryOptions({
    queryKey: [...qk.content, 'post', slug, { preview }],
    queryFn: () => getPost({ data: { slug, preview } }),
  })

export const pageQuery = (slug: string) =>
  queryOptions({ queryKey: [...qk.content, 'page', slug], queryFn: () => getPage({ data: { slug } }) })

export const aboutQuery = () =>
  queryOptions({ queryKey: [...qk.content, 'about'], queryFn: () => getAbout(), staleTime: 10 * MIN })

export const adminAboutQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'about'], queryFn: () => adminGetAbout() })

export const projectsQuery = () =>
  queryOptions({ queryKey: [...qk.content, 'projects'], queryFn: () => listProjects(), staleTime: 10 * MIN })

export const projectQuery = (slug: string) =>
  queryOptions({ queryKey: [...qk.content, 'project', slug], queryFn: () => getProject({ data: { slug } }) })

export const reposQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'repos'], queryFn: () => listRepos(), staleTime: 30 * MIN })

export const githubStatsQuery = () =>
  queryOptions({ queryKey: ['github', 'stats'], queryFn: () => getGithubStats(), staleTime: 30 * MIN })

export const nowPlayingQuery = () =>
  queryOptions({
    queryKey: ['now-playing'],
    queryFn: () => getNowPlaying(),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  })

export const spotifyTopQuery = () =>
  queryOptions({ queryKey: ['spotify', 'top'], queryFn: () => getSpotifyTop(), staleTime: 60 * MIN })

export const spotifyListeningQuery = () =>
  queryOptions({ queryKey: ['spotify', 'listening'], queryFn: () => getSpotifyListening(), staleTime: 30 * MIN })

export const askEnabledQuery = () =>
  queryOptions({ queryKey: [...qk.content, 'ask'], queryFn: () => getAskEnabled(), staleTime: 10 * MIN })

export const aiUsageQuery = () =>
  queryOptions({ queryKey: ['ai-usage'], queryFn: () => getAiUsage(), staleTime: 15 * MIN })

// ───────────── admin ─────────────
export const authQuery = () =>
  queryOptions({ queryKey: ['auth'], queryFn: () => getAuthState(), staleTime: 5 * MIN })

export const adminDashboardQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'dashboard'], queryFn: () => adminDashboard(), staleTime: 15_000 })

export const adminPostsQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'posts'], queryFn: () => adminListPosts(), staleTime: 10_000 })

export const adminPostQuery = (id: string) =>
  queryOptions({
    queryKey: [...qk.admin, 'post', id],
    queryFn: () => adminGetPost({ data: { id } }),
    staleTime: Infinity, // the editor owns this state while open
  })

export const adminRevisionsQuery = (postId: string) =>
  queryOptions({
    queryKey: [...qk.admin, 'post', postId, 'revisions'],
    queryFn: () => adminListRevisions({ data: { postId } }),
  })

export const adminRevisionQuery = (id: number) =>
  queryOptions({
    queryKey: [...qk.admin, 'revision', id],
    queryFn: () => adminGetRevision({ data: { id } }),
    staleTime: Infinity,
  })

export const adminPagesQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'pages'], queryFn: () => adminListPages(), staleTime: 10_000 })

export const adminPageQuery = (slug: string) =>
  queryOptions({
    queryKey: [...qk.admin, 'page', slug],
    queryFn: () => adminGetPage({ data: { slug } }),
    staleTime: Infinity, // the editor owns this state while open
  })

export const adminProjectsQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'projects'], queryFn: () => adminListProjects(), staleTime: 10_000 })

export const adminMediaQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'media'], queryFn: () => adminListMedia(), staleTime: 10_000 })

export const adminSpotifyStatusQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'spotify-status'], queryFn: () => adminSpotifyStatus(), staleTime: 10_000 })

export const adminPasskeysQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'passkeys'], queryFn: () => adminListPasskeys(), staleTime: 10_000 })

export const adminAskQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'ask'], queryFn: () => adminAskState(), staleTime: 10_000 })

export const adminAiUsageQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'ai-usage'], queryFn: () => adminAiUsage(), staleTime: 10_000 })

export const adminIntegrationsQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'integrations'], queryFn: () => adminIntegrations(), staleTime: 10_000 })

export const adminVisitsQuery = (days: number, bots: boolean) =>
  queryOptions({
    queryKey: [...qk.admin, 'visits', days, bots],
    queryFn: () => adminVisitStats({ data: { days, bots } }),
    staleTime: 15_000,
  })

export type MailView = 'inbox' | 'sent' | 'archive' | 'spam' | 'trash' | 'starred'

export const adminMailListQuery = (folder: MailView, q: string, page: number, sort: MailSort = 'new', only: MailOnly = 'all') =>
  queryOptions({
    queryKey: [...qk.admin, 'mail', 'list', folder, q, page, sort, only],
    queryFn: () => adminMailList({ data: { folder, q, page, sort, only } }),
    staleTime: 5_000,
  })

export const adminMailCountsQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'mail', 'counts'], queryFn: () => adminMailCounts(), staleTime: 5_000, refetchInterval: 30_000 })

export const adminMailThreadQuery = (threadId: string) =>
  queryOptions({ queryKey: [...qk.admin, 'mail', 'thread', threadId], queryFn: () => adminMailThread({ data: { threadId } }), staleTime: 5_000 })

export const adminMailSettingsQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'mail', 'settings'], queryFn: () => adminMailSettings(), staleTime: 30_000 })

export const adminInboxQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'inbox'], queryFn: () => adminListSubmissions(), staleTime: 10_000 })

export const adminNotifyQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'notify'], queryFn: () => adminNotifyState(), staleTime: 10_000 })

export const adminMcpQuery = () =>
  queryOptions({ queryKey: [...qk.admin, 'mcp'], queryFn: () => adminMcpState(), staleTime: 10_000 })
