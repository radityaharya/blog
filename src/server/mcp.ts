// Server-only. The MCP server: one tool per content-management action, backed by the same
// functions the admin UI uses. A fresh server is built per request (stateless), and only the
// tools the token's scopes allow are registered.
import { blockDocs } from '#/lib/blocks'
import { McpServer, createMcpHandler } from '@modelcontextprotocol/server'
import type { AuthInfo, CallToolResult } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { fetchGithubStats, fetchRepos } from './github'
import { MAIL_INSTRUCTIONS, MAIL_SCOPE_READ, MAIL_SCOPE_SEND, MAIL_SCOPE_WRITE, registerMailTools } from './mcp-mail'
import { renderMarkdown } from './markdown'
import { aboutInput, pageInput, postInput, projectInput, settingsInput } from './schemas'
import { slugify } from './slug'
import { fetchNowPlaying } from './spotify'
import { fetchSpotifyTop } from './spotify-top'
import { clearIntegrationCache, integrationsState } from './fns/github'
import { deletePost, getPostEditable, getRevision, listAllPosts, listRevisions, postIdForSlug, savePost } from './fns/posts'
import {
  dashboardStats,
  deleteMedia,
  deletePage,
  deleteProject,
  getMediaItem,
  getPageRaw,
  getProjectRow,
  listAllTags,
  listMedia,
  listPagesAdmin,
  projectsMerged,
  readAbout,
  readSiteSettings,
  reorderProjects,
  saveAbout,
  savePage,
  saveProject,
  saveSettings,
  storeMedia,
  updateMediaAlt,
} from './fns/site'

export const MCP_SCOPE_READ = 'mcp:read'
export const MCP_SCOPE_WRITE = 'mcp:write'

const MAX_UPLOAD = 10 * 1024 * 1024

// ───────────────────────────── results ─────────────────────────────

/** Text for every client, plus `structuredContent` for clients that read it (arrays are wrapped as `{ items }`). */
const ok = (value: unknown): CallToolResult => {
  const structured = Array.isArray(value) ? { items: value } : value && typeof value === 'object' ? (value as Record<string, unknown>) : { value }
  return { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }], structuredContent: structured }
}
const errorText = (e: unknown) => {
  if (e instanceof Error) return e.message
  // TanStack's notFound() throws a plain object, not an Error.
  if (e && typeof e === 'object' && ('isNotFound' in e || (e as { routerCode?: string }).routerCode === 'NOT_FOUND')) {
    return 'Not found. Check the id or slug with the matching list_* tool.'
  }
  return typeof e === 'string' ? e : 'Something went wrong'
}
const fail = (e: unknown): CallToolResult => ({ isError: true, content: [{ type: 'text', text: errorText(e) }] })

// ───────────────────────────── patch schemas ─────────────────────────────

/**
 * Turns a save schema into a patch schema: every field optional, `.default()` stripped (a default
 * would silently reset an omitted field), nested objects patchable, descriptions kept.
 */
function patchOf(schema: z.ZodObject): z.ZodObject {
  const shape: Record<string, z.ZodType> = {}
  for (const [key, field] of Object.entries(schema.shape) as [string, z.ZodType][]) {
    let inner: z.ZodType = field instanceof z.ZodDefault ? (field.def.innerType as z.ZodType) : field
    if (inner instanceof z.ZodOptional) inner = inner.def.innerType as z.ZodType
    if (inner instanceof z.ZodObject) inner = patchOf(inner)
    let out: z.ZodType = inner instanceof z.ZodOptional ? inner : inner.optional()
    if (field.description) out = out.describe(field.description)
    shape[key] = out
  }
  return z.object(shape)
}

const defined = <T extends Record<string, unknown>>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T

/** Merge a patch into a document: nested objects merge field by field, everything else (arrays included) is replaced. */
function mergeDeep<T extends object>(base: T, patch: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) }
  for (const [k, v] of Object.entries(defined(patch))) {
    const cur = out[k]
    out[k] =
      v && typeof v === 'object' && !Array.isArray(v) && cur && typeof cur === 'object' && !Array.isArray(cur)
        ? mergeDeep(cur as Record<string, unknown>, v as Record<string, unknown>)
        : v
  }
  return out as T
}

// ───────────────────────────── safe fetch for upload_media ─────────────────────────────

const PRIVATE_HOST =
  /^(localhost|.+\.(local|internal|localdomain|lan)|127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1?\]?$|\[?f[cd][0-9a-f]{2}:|\[?fe80:)/i

function assertPublicUrl(raw: string) {
  const url = new URL(raw)
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Only http(s) URLs can be fetched')
  if (PRIVATE_HOST.test(url.hostname)) throw new Error('That address is not public')
  return url
}

async function fetchBytes(raw: string): Promise<{ bytes: Uint8Array; type: string | undefined }> {
  let url = assertPublicUrl(raw)
  let res: Response | undefined
  for (let hop = 0; hop < 4; hop++) {
    res = await fetch(url, { redirect: 'manual' })
    const next = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && next) {
      url = assertPublicUrl(new URL(next, url).toString())
      continue
    }
    break
  }
  if (!res || (res.status >= 300 && res.status < 400)) throw new Error('Too many redirects')
  if (!res.ok) throw new Error(`Could not fetch the file (${res.status})`)
  if (Number(res.headers.get('content-length')) > MAX_UPLOAD) throw new Error('File is larger than 10 MB')
  const reader = res.body?.getReader()
  if (!reader) throw new Error('The URL returned no content')
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_UPLOAD) {
      await reader.cancel()
      throw new Error('File is larger than 10 MB')
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let at = 0
  for (const c of chunks) {
    bytes.set(c, at)
    at += c.byteLength
  }
  return { bytes, type: res.headers.get('content-type')?.split(';')[0]?.trim() }
}

// ───────────────────────────── the server ─────────────────────────────

const INSTRUCTIONS = `Manage the content of radityaharya.com: posts, pages, projects, the About page, site settings and media.

How to work:
- Start with site_overview, then list_* / get_* to see what exists.
- create_* makes something new. update_* is a PARTIAL update: send the id (or slug) plus only the fields you want to change; everything else is kept. Arrays (tags, socials, facts, tools…) are replaced as a whole, so send the full new list.
- To clear an optional field, send null. Omitting a field leaves it as is.
- Posts, pages, project bodies and the About intro are markdown. Use render_markdown to preview how markdown renders.
- Images: upload_media (from a public URL) returns a media \`key\`. Use that key as coverKey, or embed the returned \`url\` in markdown with ![alt](url).
- Posts are drafts until status is "published". The blog only appears on the public site when settings.blogEnabled is true.
- delete_* tools are permanent.

${blockDocs()}

${MAIL_INSTRUCTIONS}`

function buildServer(scopes: ReadonlySet<string>) {
  const server = new McpServer({ name: 'radityaharya-cms', version: '2.0.0' }, { instructions: INSTRUCTIONS })
  const canWrite = scopes.has(MCP_SCOPE_WRITE)

  const read = { readOnlyHint: true, openWorldHint: false }
  const write = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  const create = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  const destroy = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false }

  type Config = { title: string; description: string; inputSchema?: z.ZodType; annotations: typeof read | typeof write | typeof create | typeof destroy }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tool = (name: string, config: Config, run: (args: any) => Promise<unknown>) =>
    server.registerTool(
      name,
      config as never,
      (async (args: unknown) => {
        try {
          return ok(await run(args ?? {}))
        } catch (e) {
          return fail(e)
        }
      }) as never,
    )

  // ── overview ──
  tool(
    'site_overview',
    { title: 'Site overview', description: 'Counts of published and draft posts, pages, projects and media, plus total views, likes and the top posts.', annotations: read },
    dashboardStats,
  )

  // ── posts ──
  tool(
    'list_posts',
    {
      title: 'List posts',
      description: 'List posts, drafts included, newest first. Returns summaries (no body); use get_post for the markdown. All filters are optional.',
      inputSchema: z.object({
        status: z.enum(['draft', 'published']).optional().describe('Only posts with this status.'),
        tag: z.string().optional().describe('Only posts with this tag (name or slug).'),
        query: z.string().optional().describe('Case-insensitive text to find in the title or excerpt.'),
        limit: z.number().int().min(1).max(200).optional().describe('Maximum number of posts to return.'),
      }),
      annotations: read,
    },
    async ({ status, tag, query, limit }: { status?: 'draft' | 'published'; tag?: string; query?: string; limit?: number }) => {
      const t = tag?.toLowerCase()
      const q = query?.toLowerCase()
      const posts = (await listAllPosts()).filter(
        (p) =>
          (!status || p.status === status) &&
          (!t || p.tags.some((x) => x.slug === t || x.name.toLowerCase() === t)) &&
          (!q || p.title.toLowerCase().includes(q) || (p.excerpt ?? '').toLowerCase().includes(q)),
      )
      return limit ? posts.slice(0, limit) : posts
    },
  )
  tool(
    'get_post',
    {
      title: 'Get post',
      description: 'Get one post with its full markdown body, by id or slug.',
      inputSchema: z.object({
        id: z.string().optional().describe('Post id.'),
        slug: z.string().optional().describe('Post slug. Used when no id is given.'),
      }),
      annotations: read,
    },
    async ({ id, slug }: { id?: string; slug?: string }) => {
      const resolved = id ?? (slug ? await postIdForSlug(slug) : null)
      if (!resolved) throw new Error('Pass an id or an existing slug')
      return getPostEditable(resolved)
    },
  )
  tool(
    'list_tags',
    { title: 'List tags', description: 'Every tag with the number of posts that use it (drafts included).', annotations: read },
    listAllTags,
  )
  tool(
    'list_post_revisions',
    {
      title: 'List post revisions',
      description: 'Earlier versions of a post, newest first (the last 30 are kept). Each save that changes the title or body stores the previous version.',
      inputSchema: z.object({ postId: z.string().describe('Post id.') }),
      annotations: read,
    },
    ({ postId }: { postId: string }) => listRevisions(postId),
  )
  tool(
    'get_post_revision',
    {
      title: 'Get post revision',
      description: 'The title and markdown body of one revision. To restore it, pass them to update_post.',
      inputSchema: z.object({ id: z.number().int().describe('Revision id from list_post_revisions.') }),
      annotations: read,
    },
    ({ id }: { id: number }) => getRevision(id),
  )

  // ── pages ──
  tool('list_pages', { title: 'List pages', description: 'Standalone pages with their markdown bodies.', annotations: read }, listPagesAdmin)
  tool(
    'get_page',
    {
      title: 'Get page',
      description: 'Get one page with its markdown body.',
      inputSchema: z.object({ slug: z.string().describe('Page slug.') }),
      annotations: read,
    },
    ({ slug }: { slug: string }) => getPageRaw(slug),
  )

  // ── projects ──
  tool(
    'list_projects',
    {
      title: 'List projects',
      description:
        'Projects in display order, hidden ones included, merged with live GitHub data (stars, language, topics) when a repo is set. `body` is markdown where each "## Heading" becomes a section of the case study.',
      annotations: read,
    },
    () => projectsMerged(true),
  )
  tool(
    'get_project',
    {
      title: 'Get project',
      description: 'Get one project by id or slug.',
      inputSchema: z.object({ idOrSlug: z.string().describe('Project id or slug (the slug is the name, lowercased and hyphenated).') }),
      annotations: read,
    },
    ({ idOrSlug }: { idOrSlug: string }) => getProjectRow(idOrSlug),
  )

  // ── about / settings ──
  tool(
    'get_about',
    { title: 'Get About page', description: 'All About page content as JSON: headline, intro (markdown), buttons, facts, "what I do" cards, experience and tools.', annotations: read },
    readAbout,
  )
  tool(
    'get_settings',
    { title: 'Get site settings', description: 'Site settings: name, tagline, hero copy and buttons, location, email, socials, the "now" text and the blog toggle.', annotations: read },
    readSiteSettings,
  )

  // ── media ──
  tool(
    'list_media',
    { title: 'List media', description: 'Uploaded files, newest first. Use a `key` as a post or project coverKey, or embed its `url` in markdown.', annotations: read },
    listMedia,
  )
  tool(
    'get_media',
    {
      title: 'Get media',
      description: 'Get one media item (url, size, dimensions, alt text) by key.',
      inputSchema: z.object({ key: z.string().describe('Media key, e.g. "uploads/2026/12/cover-ab12cd34.png".') }),
      annotations: read,
    },
    ({ key }: { key: string }) => getMediaItem(key),
  )

  // ── markdown ──
  tool(
    'render_markdown',
    {
      title: 'Preview markdown',
      description: 'Render markdown the way the site does, including content blocks (:::callout, ::::tabs, ::github …; see the server instructions). Returns the HTML, table of contents and estimated reading time. Nothing is saved.',
      inputSchema: z.object({ markdown: z.string().max(500_000).describe('Markdown to render.') }),
      annotations: read,
    },
    ({ markdown }: { markdown: string }) => renderMarkdown(markdown),
  )

  // ── integrations ──
  tool(
    'get_integrations',
    { title: 'Integration status', description: 'Which GitHub accounts and which Spotify account are connected, and whether each provider is configured.', annotations: read },
    integrationsState,
  )
  tool(
    'get_github_stats',
    {
      title: 'GitHub stats',
      description: 'The GitHub numbers shown on the home page across connected accounts: commits, pull requests, issues, reviews, repos, stars, followers and top languages. Cached for a while.',
      inputSchema: z.object({
        includeDays: z.boolean().optional().describe('Also return the daily contribution calendar (about 365 entries). Off by default.'),
      }),
      annotations: { ...read, openWorldHint: true },
    },
    async ({ includeDays }: { includeDays?: boolean }) => {
      const stats = await fetchGithubStats()
      if (!stats) return null
      if (includeDays) return stats
      const { days: _days, ...rest } = stats
      return rest
    },
  )
  tool(
    'list_github_repos',
    {
      title: 'List GitHub repos',
      description: 'Public, non-fork repositories across connected accounts. Use a repo `name` as a project `repo`.',
      annotations: { ...read, openWorldHint: true },
    },
    async () => (await fetchRepos()).filter((r) => !r.isFork),
  )
  tool(
    'get_spotify',
    {
      title: 'Spotify',
      description: 'What is playing on Spotify right now (null when nothing is) and the top artists, tracks and genres shown on the home page.',
      annotations: { ...read, openWorldHint: true },
    },
    async () => {
      const [nowPlaying, top] = await Promise.all([fetchNowPlaying().catch(() => null), fetchSpotifyTop().catch(() => null)])
      return { nowPlaying, top }
    },
  )

  // Mail has its own scopes and is registered whether or not content writes are allowed.
  if ([MAIL_SCOPE_READ, MAIL_SCOPE_WRITE, MAIL_SCOPE_SEND].some((s) => scopes.has(s))) registerMailTools(tool as never, scopes, { read, write, create })

  if (!canWrite) return server

  // ── posts ──
  const createPost = postInput.omit({ id: true })
  tool(
    'create_post',
    {
      title: 'Create post',
      description: 'Create a new post. Returns its id and slug. Use status "draft" to keep it private while writing.',
      inputSchema: createPost,
      annotations: create,
    },
    (data: z.output<typeof createPost>) => savePost(data),
  )
  const patchPost = patchOf(createPost).extend({ id: z.string().describe('Id of the post to change.') })
  tool(
    'update_post',
    {
      title: 'Update post',
      description: 'Change fields of an existing post. Send the id and only the fields to change; the rest are kept. `tags` replaces the whole list. To publish, set status to "published".',
      inputSchema: patchPost,
      annotations: write,
    },
    async ({ id, ...patch }: { id: string } & Record<string, unknown>) => {
      const cur = await getPostEditable(id)
      return savePost(
        postInput.parse({
          id,
          slug: cur.slug,
          title: cur.title,
          excerpt: cur.excerpt,
          body: cur.body,
          coverKey: cur.coverKey,
          status: cur.status,
          featured: cur.featured,
          seoTitle: cur.seoTitle,
          seoDescription: cur.seoDescription,
          publishedAt: cur.publishedAt,
          tags: cur.tags,
          ...defined(patch),
        }),
      )
    },
  )
  tool(
    'delete_post',
    {
      title: 'Delete post',
      description: 'Permanently delete a post and its revisions. This cannot be undone; set status to "draft" with update_post to unpublish instead.',
      inputSchema: z.object({ id: z.string().describe('Post id.') }),
      annotations: destroy,
    },
    ({ id }: { id: string }) => deletePost(id),
  )

  // ── pages ──
  const createPage = pageInput.omit({ originalSlug: true })
  tool(
    'create_page',
    { title: 'Create page', description: 'Create a standalone markdown page served at /<slug>, and optionally at the root of its own subdomain. Fails if a page with that slug already exists; use update_page to change it.', inputSchema: createPage, annotations: create },
    async (data: z.output<typeof createPage>) => {
      const exists = await getPageRaw(slugify(data.slug)).then(
        () => true,
        () => false,
      )
      if (exists) throw new Error(`A page with slug "${slugify(data.slug)}" already exists. Use update_page instead.`)
      return savePage(data)
    },
  )
  const patchPage = patchOf(createPage)
    .omit({ slug: true })
    .extend({
      slug: z.string().describe('Current slug of the page to change.'),
      newSlug: z.string().min(1).max(100).optional().describe('Set to rename the page. Its URL changes with it.'),
    })
  tool(
    'update_page',
    {
      title: 'Update page',
      description: 'Change fields of an existing page. Send its slug and only the fields to change.',
      inputSchema: patchPage,
      annotations: write,
    },
    async ({ slug, newSlug, ...patch }: { slug: string; newSlug?: string } & Record<string, unknown>) => {
      const cur = await getPageRaw(slug)
      return savePage(
        pageInput.parse({
          originalSlug: cur.slug,
          slug: newSlug ?? cur.slug,
          title: cur.title,
          body: cur.body,
          seoDescription: cur.seoDescription,
          showInNav: cur.showInNav,
          navOrder: cur.navOrder,
          subdomain: cur.subdomain,
          ...defined(patch),
          site: patch.site ? mergeDeep(cur.site, patch.site as Record<string, unknown>) : cur.site,
        }),
      )
    },
  )
  tool(
    'delete_page',
    {
      title: 'Delete page',
      description: 'Permanently delete a page. This cannot be undone.',
      inputSchema: z.object({ slug: z.string().describe('Page slug.') }),
      annotations: destroy,
    },
    ({ slug }: { slug: string }) => deletePage(slug),
  )

  // ── projects ──
  const createProject = projectInput.omit({ id: true })
  tool(
    'create_project',
    { title: 'Create project', description: 'Create a project. Returns its id.', inputSchema: createProject, annotations: create },
    (data: z.output<typeof createProject>) => saveProject(data),
  )
  const patchProject = patchOf(createProject).extend({ id: z.string().describe('Id of the project to change (from list_projects).') })
  tool(
    'update_project',
    {
      title: 'Update project',
      description: 'Change fields of an existing project. Send the id and only the fields to change.',
      inputSchema: patchProject,
      annotations: write,
    },
    async ({ id, ...patch }: { id: string } & Record<string, unknown>) => {
      const cur = await getProjectRow(id)
      return saveProject(
        projectInput.parse({
          id: cur.id,
          name: cur.name,
          repo: cur.repo,
          url: cur.url,
          description: cur.description,
          body: cur.body,
          coverKey: cur.coverKey,
          featured: cur.featured,
          hidden: cur.hidden,
          sortOrder: cur.sortOrder,
          ...defined(patch),
        }),
      )
    },
  )
  tool(
    'delete_project',
    {
      title: 'Delete project',
      description: 'Permanently delete a project. To just remove it from the site, use update_project with hidden: true.',
      inputSchema: z.object({ id: z.string().describe('Project id.') }),
      annotations: destroy,
    },
    ({ id }: { id: string }) => deleteProject(id),
  )
  tool(
    'reorder_projects',
    {
      title: 'Reorder projects',
      description: 'Set the manual project order. Featured projects still list first.',
      inputSchema: z.object({ ids: z.array(z.string()).max(500).describe('Project ids from first to last.') }),
      annotations: write,
    },
    ({ ids }: { ids: string[] }) => reorderProjects(ids),
  )

  // ── about / settings ──
  const patchAbout = patchOf(aboutInput)
  tool(
    'update_about',
    {
      title: 'Update About page',
      description: 'Change parts of the About page. Send only the fields to change. The buttons merge field by field; lists (facts, what, experience, tools) are replaced as a whole.',
      inputSchema: patchAbout,
      annotations: write,
    },
    async (patch: Record<string, unknown>) => saveAbout(aboutInput.parse(mergeDeep(await readAbout(), patch))),
  )
  const patchSettings = patchOf(settingsInput)
  tool(
    'update_settings',
    {
      title: 'Update site settings',
      description: 'Change site settings (name, hero, contact, socials, "now", blog toggle). Send only the fields to change. The hero buttons merge field by field; `socials` is replaced as a whole.',
      inputSchema: patchSettings,
      annotations: write,
    },
    async (patch: Record<string, unknown>) => saveSettings(settingsInput.parse(mergeDeep(await readSiteSettings(), patch))),
  )

  // ── media ──
  const uploadInput = z
    .object({
      filename: z.string().min(1).max(200).describe('File name with extension, e.g. "cover.png". The extension decides the stored file type.'),
      sourceUrl: z.url().optional().describe('Public http(s) URL to download the file from. Preferred over base64.'),
      dataBase64: z.string().optional().describe('The file itself as base64 (no data: prefix). Only for small files.'),
      contentType: z.string().max(100).optional().describe('MIME type, e.g. "image/png". Detected from the download when omitted.'),
      alt: z.string().max(500).optional().describe('Alt text describing the image, for accessibility.'),
    })
    .refine((v) => !!v.dataBase64 !== !!v.sourceUrl, 'Pass exactly one of sourceUrl or dataBase64')
  tool(
    'upload_media',
    {
      title: 'Upload media',
      description: 'Store a file (max 10 MB) from a public URL or base64 data. Returns the media `key` (use as coverKey) and public `url` (embed in markdown).',
      inputSchema: uploadInput,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (a: z.output<typeof uploadInput>) => {
      let bytes: Uint8Array
      let type = a.contentType
      if (a.sourceUrl) {
        const got = await fetchBytes(a.sourceUrl)
        bytes = got.bytes
        type ??= got.type
      } else {
        bytes = Uint8Array.from(atob(a.dataBase64!), (c) => c.charCodeAt(0))
        if (bytes.byteLength > MAX_UPLOAD) throw new Error('File is larger than 10 MB')
      }
      return storeMedia(
        { name: a.filename, type: type ?? 'application/octet-stream', size: bytes.byteLength, body: bytes.buffer as ArrayBuffer },
        { alt: a.alt },
      )
    },
  )
  tool(
    'update_media_alt',
    {
      title: 'Update media alt text',
      description: 'Set or clear the alt text of a media item.',
      inputSchema: z.object({
        key: z.string().describe('Media key.'),
        alt: z.string().max(500).nullable().describe('New alt text, or null to clear it.'),
      }),
      annotations: write,
    },
    ({ key, alt }: { key: string; alt: string | null }) => updateMediaAlt(key, alt),
  )
  tool(
    'delete_media',
    {
      title: 'Delete media',
      description: 'Permanently delete a file from storage. Posts or projects still pointing at its key will show no image.',
      inputSchema: z.object({ key: z.string().describe('Media key.') }),
      annotations: destroy,
    },
    ({ key }: { key: string }) => deleteMedia(key),
  )

  // ── integrations ──
  tool(
    'refresh_integrations',
    { title: 'Refresh integrations', description: 'Clear the cached GitHub and Spotify data so the home page refetches it on the next visit.', annotations: write },
    clearIntegrationCache,
  )

  return server
}

/** Serve one MCP request for a verified access token. */
export async function serveMcp(request: Request, claims: { scope?: string; azp?: string; sub?: string }) {
  const scopes = new Set((claims.scope ?? '').split(' ').filter(Boolean))
  const authInfo: AuthInfo = { token: '', clientId: claims.azp ?? 'unknown', scopes: [...scopes], extra: { sub: claims.sub } }
  const handler = createMcpHandler(() => buildServer(scopes), { legacy: 'stateless' })
  return handler.fetch(request, { authInfo })
}
