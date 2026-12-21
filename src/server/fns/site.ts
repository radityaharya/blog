import { createServerFn } from '@tanstack/react-start'
import { notFound } from '@tanstack/react-router'
import { z } from 'zod'
import { env } from '../env'
import { forgetFlags } from '../flags'
import { adminOnly } from '../auth'
import { renderMarkdown, slugify } from '../markdown'
import { mediaUrl } from '../media-url'
import type { PageSite } from '#/lib/types'
import type { AboutContent, AboutPageData, DashboardStats, MediaItem, Page, Project, ProjectDetail, SiteSettings } from '#/lib/types'
import { fetchRepos } from '../github'
import { RESERVED_SUBDOMAINS, ROOT_DOMAIN, cleanSubdomain, isValidSubdomain } from '#/lib/subdomain'
import { attachSubdomain, detachSubdomain, subdomainStatus } from '../cloudflare'
import type { DomainResult } from '../cloudflare'

// ───────────────────────────── settings ─────────────────────────────

export const DEFAULT_SETTINGS: SiteSettings = {
  name: 'Raditya Harya',
  tagline: 'Software engineer',
  heroTitle: 'I build things for the web and automate the boring parts.',
  heroBody:
    "I'm Raditya, a software engineer from Indonesia. I write about web development, self-hosting, Cloudflare, and whatever I'm tinkering with lately.",
  heroPrimaryCta: { label: 'See my work', href: '/projects' },
  heroSecondaryCta: { label: 'About me', href: '/about' },
  location: 'Indonesia',
  email: 'contact@radityaharya.com',
  socials: [
    { label: 'GitHub', href: 'https://github.com/radityaharya' },
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/radityaharya' },
    { label: 'Bluesky', href: 'https://bsky.app/profile/radityaharya.com' },
  ],
  now: '',
  blogEnabled: false,
  cursorsEnabled: false,
  trackingEnabled: false,
}

async function readSettings(): Promise<SiteSettings> {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'site'").first<string>('value')
  return row ? { ...DEFAULT_SETTINGS, ...JSON.parse(row) } : DEFAULT_SETTINGS
}

export const getSettings = createServerFn({ method: 'GET' }).handler(readSettings)

const cta = (what: string) =>
  z
    .object({
      label: z.string().max(60).describe('Button text. An empty label hides the button.'),
      href: z.string().max(300).describe('Link target: a site path like "/projects" or a full https URL.'),
    })
    .describe(what)

export const settingsInput = z.object({
  name: z.string().min(1).max(100).describe('Your name, shown in the nav, footer and page titles.'),
  tagline: z.string().max(200).describe('Short job title or tagline, e.g. "Software engineer".'),
  heroTitle: z.string().max(300).describe('Home page headline.'),
  heroBody: z.string().max(2000).describe('Home page paragraph under the headline.'),
  heroPrimaryCta: cta('Primary (filled) hero button on the home page.'),
  heroSecondaryCta: cta('Secondary (outlined) hero button on the home page.'),
  location: z.string().max(100).describe('Where you are based, e.g. "Indonesia".'),
  email: z.string().max(200).describe('Public contact email used by the contact page.'),
  socials: z
    .array(
      z.object({
        label: z.string().max(40).describe('Network name, e.g. "GitHub".'),
        href: z.string().max(300).describe('Full profile URL.'),
      }),
    )
    .max(12)
    .describe('Social links, in display order. Replaces the whole list.'),
  now: z.string().max(5000).describe('The "now" blurb (what you are up to). Markdown allowed.'),
  blogEnabled: z.boolean().default(false).describe('Show the blog (list, posts, tags, RSS) on the public site.'),
  cursorsEnabled: z.boolean().default(false).describe("Show other visitors' live cursors on public pages."),
  trackingEnabled: z.boolean().default(false).describe('Record page views (IP, place, device) for the admin Visitors page.'),
})

export const readSiteSettings = readSettings

export async function saveSettings(data: z.output<typeof settingsInput>) {
  forgetFlags()
  await env.DB.prepare(
    "INSERT INTO settings (key, value) VALUES ('site', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
  )
    .bind(JSON.stringify(data))
    .run()
  return data
}

export const adminSaveSettings = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(settingsInput)
  .handler(({ data }) => saveSettings(data))

// ───────────────────────────── about ─────────────────────────────

export const DEFAULT_ABOUT: AboutContent = {
  seoTitle: 'About',
  seoDescription: 'A software engineer from Indonesia focused on web development and automation.',
  badge: 'Software engineer',
  headline: "Hi, I'm Raditya.",
  intro:
    "I'm a software engineer from Indonesia focused on web development and automation. I enjoy building efficient solutions and sharing what I learn through writing and open source.\n\nMy work is robust web applications and automating repetitive tasks. Some people question spending hours automating a five-minute task. I'd rather build systems that scale and maintain themselves.",
  primaryCta: { label: 'Get in touch', href: '/contact' },
  secondaryCta: { label: 'See my work', href: '/projects' },
  facts: [
    { label: 'Based in', value: 'Indonesia' },
    { label: 'Stack', value: 'React, TypeScript, Node.js, Python' },
    { label: 'Hosting', value: 'Cloudflare Workers, Railway, Fly.io' },
  ],
  whatTitle: 'What I do',
  what: [
    { icon: 'layout', tone: 'aqua', title: 'Web applications', body: 'React and TypeScript front ends with server code that stays out of the way.' },
    { icon: 'zap', tone: 'brand', title: 'Automation', body: 'Scripts, bots and workflows that take repetitive jobs off your plate.' },
    { icon: 'server', tone: 'lilac', title: 'Self-hosting', body: 'Docker, tunnels and DNS for services you run yourself.' },
  ],
  experienceTitle: 'Experience',
  experience: [],
  toolsTitle: 'Tools I reach for',
  tools: ['React', 'Next.js', 'React Native', 'Astro', 'Node.js', 'TypeScript', 'Tailwind CSS', 'PostgreSQL', 'MongoDB', 'Python', 'Docker', 'Cloudflare Workers'],
}

export async function readAbout(): Promise<AboutContent> {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'about'").first<string>('value')
  return row ? { ...DEFAULT_ABOUT, ...JSON.parse(row) } : DEFAULT_ABOUT
}

export const getAbout = createServerFn({ method: 'GET' }).handler(async (): Promise<AboutPageData> => {
  const about = await readAbout()
  return { ...about, introHtml: (await renderMarkdown(about.intro)).html }
})

export const adminGetAbout = createServerFn({ method: 'GET' }).middleware([adminOnly]).handler(readAbout)

const link = (what: string) =>
  z
    .object({
      label: z.string().max(60).describe('Button text.'),
      href: z.string().max(300).describe('Site path like "/contact" or a full https URL.'),
    })
    .describe(what)

export const aboutInput = z.object({
  seoTitle: z.string().max(100).describe('<title> for the About page.'),
  seoDescription: z.string().max(300).describe('Meta description for the About page.'),
  badge: z.string().max(80).describe('Small pill above the headline, e.g. "Software engineer".'),
  headline: z.string().max(200).describe('Main About headline.'),
  intro: z.string().max(10_000).describe('Intro text as markdown. Separate paragraphs with a blank line.'),
  primaryCta: link('Primary (filled) button under the intro.'),
  secondaryCta: link('Secondary (outlined) button under the intro.'),
  facts: z
    .array(
      z.object({
        label: z.string().max(40).describe('Fact name, e.g. "Based in".'),
        value: z.string().max(300).describe('Fact value, e.g. "Indonesia".'),
      }),
    )
    .max(12)
    .describe('Quick facts list beside the intro. Replaces the whole list.'),
  whatTitle: z.string().max(100).describe('Heading of the "what I do" section.'),
  what: z
    .array(
      z.object({
        icon: z
          .enum(['layout', 'server', 'zap', 'smartphone', 'code', 'cloud', 'terminal', 'database'])
          .describe('Lucide icon name.'),
        tone: z.enum(['aqua', 'brand', 'lilac', 'peach']).describe('Card accent colour. "brand" is the lime accent; use at most two tones per page.'),
        title: z.string().max(80).describe('Card title.'),
        body: z.string().max(400).describe('Card text.'),
      }),
    )
    .max(6)
    .describe('"What I do" cards (max 6). Replaces the whole list.'),
  experienceTitle: z.string().max(100).describe('Heading of the experience section.'),
  experience: z
    .array(
      z.object({
        period: z.string().max(60).describe('Date range, e.g. "2022 – now".'),
        role: z.string().max(120).describe('Job title.'),
        org: z.string().max(120).describe('Company or organisation.'),
      }),
    )
    .max(20)
    .describe('Work history, newest first. Replaces the whole list.'),
  toolsTitle: z.string().max(100).describe('Heading of the tools section.'),
  tools: z.array(z.string().max(60)).max(60).describe('Tool and technology names. Replaces the whole list.'),
})

export async function saveAbout(data: z.output<typeof aboutInput>) {
  await env.DB.prepare(
    "INSERT INTO settings (key, value) VALUES ('about', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
  )
    .bind(JSON.stringify(data))
    .run()
  return data
}

export const adminSaveAbout = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(aboutInput)
  .handler(({ data }) => saveAbout(data))

// ───────────────────────────── pages ─────────────────────────────

interface PageRow {
  slug: string
  title: string
  body: string
  seo_description: string | null
  show_in_nav: number
  nav_order: number
  subdomain: string | null
  site: string | null
  updated_at: number
}
const linkField = z
  .object({
    label: z.string().max(60).describe('Link text. An empty label hides the link or button.'),
    href: z
      .string()
      .max(500)
      .refine((v) => v === '' || /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(v), 'Use https://, mailto:, a /path or a #section')
      .describe('Destination: https://…, mailto:…, a /path, or #heading-id to jump to a section of the page.'),
  })
  .describe('A link.')
const noLink = { label: '', href: '' }

export const pageSiteInput = z.object({
  brand: z.string().max(60).default('').describe('Name shown in the header and footer. Empty uses the page title.'),
  logoKey: z.string().max(500).nullable().default(null).describe('Media-library key (or https URL) of the logo. Null shows a lime tile with the first letter of the brand.'),
  badge: z.string().max(60).default('').describe('Small label above the hero headline, e.g. "Open source". Empty hides it.'),
  hero: z.boolean().default(true).describe('Show the lime hero panel at the top. When off, the page title is a plain heading.'),
  heroTitle: z.string().max(200).default('').describe('Hero headline. Empty uses the page title.'),
  heroBody: z.string().max(400).default('').describe("Hero paragraph under the headline. Empty uses the page's SEO description."),
  primaryCta: linkField.default(noLink).describe('Main hero button, also shown in the header.'),
  secondaryCta: linkField.default(noLink).describe('Secondary hero button.'),
  nav: z.array(linkField).max(8).default([]).describe('Links in the header. Replaces the whole list.'),
  footerText: z.string().max(200).default('').describe('Footer line. Empty shows "© <year> <brand>".'),
  footerLinks: z.array(linkField).max(8).default([]).describe('Links in the footer. Replaces the whole list.'),
  attribution: z.boolean().default(false).describe('Show a small "Made by Raditya Harya" link in the footer.'),
  themeToggle: z.boolean().default(true).describe('Show the light/dark switch in the header.'),
})

function parseSite(json: string | null): PageSite {
  let raw: unknown = {}
  try {
    raw = json ? JSON.parse(json) : {}
  } catch {}
  const parsed = pageSiteInput.safeParse(raw)
  return parsed.success ? parsed.data : pageSiteInput.parse({})
}

const toPage = (r: PageRow): Page => ({
  slug: r.slug,
  title: r.title,
  body: r.body,
  seoDescription: r.seo_description,
  showInNav: !!r.show_in_nav,
  navOrder: r.nav_order,
  subdomain: r.subdomain,
  site: parseSite(r.site),
  updatedAt: r.updated_at,
})

export const getPage = createServerFn({ method: 'GET' })
  .validator(z.object({ slug: z.string() }))
  .handler(async ({ data }): Promise<Page> => {
    const row = await env.DB.prepare('SELECT * FROM pages WHERE slug = ?').bind(data.slug).first<PageRow>()
    if (!row) throw notFound()
    const { html } = await renderMarkdown(row.body)
    return { ...toPage(row), html }
  })

/** The page served at the root of `<subdomain>.radityaharya.com`, or null. */
export const getPageBySubdomain = createServerFn({ method: 'GET' })
  .validator(z.object({ subdomain: z.string() }))
  .handler(async ({ data }): Promise<Page | null> => {
    const row = await env.DB.prepare('SELECT * FROM pages WHERE subdomain = ?').bind(data.subdomain).first<PageRow>()
    if (!row) return null
    const { html } = await renderMarkdown(row.body)
    return { ...toPage(row), html }
  })

export const listNavPages = createServerFn({ method: 'GET' }).handler(async () => {
  const { results } = await env.DB.prepare(
    'SELECT slug, title FROM pages WHERE show_in_nav = 1 ORDER BY nav_order, title',
  ).all<{ slug: string; title: string }>()
  return results
})

export async function listPagesAdmin() {
  const { results } = await env.DB.prepare('SELECT * FROM pages ORDER BY nav_order, title').all<PageRow>()
  return results.map(toPage)
}

export async function getPageRaw(slug: string): Promise<Page> {
  const row = await env.DB.prepare('SELECT * FROM pages WHERE slug = ?').bind(slug).first<PageRow>()
  if (!row) throw notFound()
  return toPage(row)
}

export const pageInput = z.object({
  originalSlug: z.string().optional().describe('Current slug of an existing page. Pass it together with a new `slug` to rename the page.'),
  slug: z.string().min(1).max(100).describe('URL slug, e.g. "contact" serves /contact. Lowercased and cleaned automatically.'),
  title: z.string().min(1).max(200).describe('Page title.'),
  body: z.string().max(500_000).describe('Page content as markdown.'),
  seoDescription: z.string().max(300).nullable().optional().describe('Meta description for search results. Null clears it.'),
  showInNav: z.boolean().default(false).describe('Add a link to this page in the site navigation.'),
  navOrder: z.number().int().default(0).describe('Position in the navigation; lower numbers come first.'),
  subdomain: z
    .string()
    .max(63)
    .nullable()
    .optional()
    .describe(
      'Serve this page at the root of its own subdomain, e.g. "vaulty" serves it at vaulty.radityaharya.com. A single lowercase label (letters, digits, hyphens). Null or empty removes the subdomain. The hostname is attached to the Worker automatically.',
    ),
  site: pageSiteInput
    .optional()
    .describe('Branding, hero, header links and footer for the page when it is served on its own subdomain. Ignored on the normal /<slug> URL. Omit to keep the current design.'),
})

export interface SavePageResult {
  slug: string
  subdomain: string | null
  /** Outcome of attaching or detaching the hostname with Cloudflare. Absent when the subdomain did not change. */
  domain?: DomainResult
}

export async function savePage(data: z.output<typeof pageInput>): Promise<SavePageResult> {
  const slug = slugify(data.slug)
  const now = Date.now()
  const requested = data.subdomain === undefined ? undefined : data.subdomain ? cleanSubdomain(data.subdomain) : null
  if (requested && !isValidSubdomain(requested)) {
    throw new Error(
      RESERVED_SUBDOMAINS.has(requested)
        ? `"${requested}" is reserved. Pick another subdomain.`
        : `"${requested}" is not a valid subdomain. Use lowercase letters, digits and hyphens.`,
    )
  }

  const existing = await env.DB.prepare('SELECT subdomain, site FROM pages WHERE slug = ?')
    .bind(data.originalSlug ?? slug)
    .first<{ subdomain: string | null; site: string | null }>()
  const previous = existing?.subdomain ?? null
  const siteJson = data.site ? JSON.stringify(data.site) : (existing?.site ?? null)
  // Omitted means keep what the page has now.
  const next = requested === undefined ? previous : requested

  if (next) {
    const taken = await env.DB.prepare('SELECT slug FROM pages WHERE subdomain = ? AND slug != ?')
      .bind(next, data.originalSlug ?? slug)
      .first<{ slug: string }>()
    if (taken) throw new Error(`${next}.${ROOT_DOMAIN} is already used by the page "${taken.slug}".`)
  }

  const stmts = []
  if (data.originalSlug && data.originalSlug !== slug) {
    stmts.push(env.DB.prepare('DELETE FROM pages WHERE slug = ?').bind(data.originalSlug))
  }
  stmts.push(
    env.DB.prepare(
      `INSERT INTO pages (slug, title, body, seo_description, show_in_nav, nav_order, subdomain, site, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
       ON CONFLICT (slug) DO UPDATE SET title = ?2, body = ?3, seo_description = ?4, show_in_nav = ?5, nav_order = ?6, subdomain = ?7, site = ?8, updated_at = ?9`,
    ).bind(slug, data.title, data.body, data.seoDescription ?? null, data.showInNav ? 1 : 0, data.navOrder, next, siteJson, now),
  )
  await env.DB.batch(stmts)

  let domain: DomainResult | undefined
  if (next !== previous) {
    if (previous) await detachSubdomain(previous)
    if (next) domain = await attachSubdomain(next)
    else domain = { state: 'detached' }
  } else if (next) {
    // Unchanged subdomain: retry the attach if an earlier one failed. PUT is idempotent.
    const status = await subdomainStatus(next)
    if (status.state === 'unchanged') domain = await attachSubdomain(next)
    else if (status.state === 'error') domain = status
  }
  return { slug, subdomain: next, domain }
}

export async function deletePage(slug: string) {
  const row = await env.DB.prepare('SELECT subdomain FROM pages WHERE slug = ?').bind(slug).first<{ subdomain: string | null }>()
  await env.DB.prepare('DELETE FROM pages WHERE slug = ?').bind(slug).run()
  const domain = row?.subdomain ? await detachSubdomain(row.subdomain) : undefined
  return { ok: true, domain }
}

export const adminListPages = createServerFn({ method: 'GET' }).middleware([adminOnly]).handler(listPagesAdmin)

export const adminSavePage = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(pageInput)
  .handler(({ data }) => savePage(data))

export const adminDeletePage = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ slug: z.string() }))
  .handler(({ data }) => deletePage(data.slug))

// ───────────────────────────── projects ─────────────────────────────

interface ProjectRow {
  id: string
  name: string
  body: string
  repo: string | null
  url: string | null
  description: string | null
  cover_key: string | null
  featured: number
  hidden: number
  sort_order: number
}
const toProject = (r: ProjectRow): Project => ({
  id: r.id,
  slug: slugify(r.name) || r.id,
  name: r.name,
  body: r.body ?? '',
  repo: r.repo,
  url: r.url,
  description: r.description,
  coverKey: r.cover_key,
  coverUrl: mediaUrl(r.cover_key),
  featured: !!r.featured,
  hidden: !!r.hidden,
  sortOrder: r.sort_order,
})

export async function projectsMerged(includeHidden: boolean): Promise<Project[]> {
  const [{ results }, repos] = await Promise.all([
    env.DB.prepare(
      `SELECT * FROM projects ${includeHidden ? '' : 'WHERE hidden = 0'} ORDER BY featured DESC, sort_order, name`,
    ).all<ProjectRow>(),
    fetchRepos().catch(() => []),
  ])
  const byName = new Map(repos.map((r) => [r.name.toLowerCase(), r]))
  return results.map((row) => {
    const p = toProject(row)
    const gh = p.repo ? byName.get(p.repo.toLowerCase()) : undefined
    if (!gh) return p
    return {
      ...p,
      description: p.description ?? gh.description,
      url: p.url ?? gh.homepage,
      stars: gh.stars,
      language: gh.language,
      topics: gh.topics,
      pushedAt: gh.pushedAt,
    }
  })
}

export const listProjects = createServerFn({ method: 'GET' }).handler(() => projectsMerged(false))

export const getProject = createServerFn({ method: 'GET' })
  .validator(z.object({ slug: z.string() }))
  .handler(async ({ data }): Promise<ProjectDetail> => {
    const list = await projectsMerged(false)
    const i = list.findIndex((p) => p.slug === data.slug)
    if (i < 0) throw notFound()
    const project = list[i]!
    const [intro, ...rest] = project.body.split(/^## +/m)
    const chunks = [
      ...(intro?.trim() ? [{ title: null as string | null, md: intro }] : []),
      ...rest.map((chunk) => {
        const [title = '', ...lines] = chunk.split('\n')
        return { title: title.trim() as string | null, md: lines.join('\n') }
      }),
    ]
    const sections = await Promise.all(
      chunks.map(async (c) => ({ title: c.title, html: (await renderMarkdown(c.md)).html })),
    )
    const nextProject = list.length > 1 ? list[(i + 1) % list.length]! : null
    const repo = project.repo
    return {
      ...project,
      sections,
      next: nextProject ? { slug: nextProject.slug, name: nextProject.name } : null,
      githubUrl: repo ? (/^https?:\/\//i.test(repo) ? repo : `https://github.com/${repo.includes('/') ? repo : `${env.GITHUB_USERNAME}/${repo}`}`) : null,
    }
  })

export const adminListProjects = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .handler(() => projectsMerged(true))

export const projectInput = z.object({
  id: z.string().optional().describe('Project id. Omit to create; pass an existing id to overwrite that project.'),
  name: z.string().min(1).max(120).describe('Project name. The URL slug (/projects/<slug>) is made from it.'),
  repo: z
    .string()
    .max(120)
    .nullable()
    .optional()
    .describe('GitHub repo name, e.g. "blog", or "owner/blog". When set, stars, language, topics and a missing description or url are pulled from GitHub.'),
  url: z.string().max(500).nullable().optional().describe('Live site or demo URL. Falls back to the GitHub homepage field.'),
  description: z.string().max(1000).nullable().optional().describe('One or two sentences shown on the project card. Falls back to the GitHub description.'),
  body: z
    .string()
    .max(50_000)
    .default('')
    .describe('Case study as markdown. Text before the first heading is the intro; each "## Heading" starts a titled section on the project page.'),
  coverKey: z.string().nullable().optional().describe('Media `key` of the cover image (from list_media or upload_media). Null removes it.'),
  featured: z.boolean().default(false).describe('Show first in project lists.'),
  hidden: z.boolean().default(false).describe('Hide the project from the public site without deleting it.'),
  sortOrder: z.number().int().default(0).describe('Manual position; lower numbers come first. reorder_projects sets this for you.'),
})

export async function getProjectRow(idOrSlug: string): Promise<Project> {
  const { results } = await env.DB.prepare('SELECT * FROM projects').all<ProjectRow>()
  const row = results.find((r) => r.id === idOrSlug) ?? results.find((r) => toProject(r).slug === idOrSlug)
  if (!row) throw new Error(`No project with id or slug "${idOrSlug}"`)
  return toProject(row)
}

export async function saveProject(data: z.output<typeof projectInput>) {
  const id = data.id ?? crypto.randomUUID()
  await env.DB.prepare(
    `INSERT INTO projects (id, name, repo, url, description, cover_key, featured, hidden, sort_order, updated_at, body)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
     ON CONFLICT (id) DO UPDATE SET name = ?2, repo = ?3, url = ?4, description = ?5, cover_key = ?6,
       featured = ?7, hidden = ?8, sort_order = ?9, updated_at = ?10, body = ?11`,
  )
    .bind(
      id,
      data.name,
      data.repo || null,
      data.url || null,
      data.description || null,
      data.coverKey ?? null,
      data.featured ? 1 : 0,
      data.hidden ? 1 : 0,
      data.sortOrder,
      Date.now(),
      data.body,
    )
    .run()
  return { id }
}

export async function deleteProject(id: string) {
  await env.DB.prepare('DELETE FROM projects WHERE id = ?').bind(id).run()
  return { ok: true }
}

export async function reorderProjects(ids: string[]) {
  if (ids.length)
    await env.DB.batch(ids.map((id, i) => env.DB.prepare('UPDATE projects SET sort_order = ? WHERE id = ?').bind(i, id)))
  return { ok: true }
}

export const adminSaveProject = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(projectInput)
  .handler(({ data }) => saveProject(data))

export const adminDeleteProject = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ id: z.string() }))
  .handler(({ data }) => deleteProject(data.id))

export const adminReorderProjects = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ ids: z.array(z.string()).max(500) }))
  .handler(({ data }) => reorderProjects(data.ids))

// ───────────────────────────── media (R2) ─────────────────────────────

interface MediaRow {
  key: string
  filename: string
  content_type: string
  size: number
  width: number | null
  height: number | null
  alt: string | null
  created_at: number
}
const toMedia = (r: MediaRow): MediaItem => ({
  key: r.key,
  url: mediaUrl(r.key)!,
  filename: r.filename,
  contentType: r.content_type,
  size: r.size,
  width: r.width,
  height: r.height,
  alt: r.alt,
  createdAt: r.created_at,
})

export async function listMedia() {
  const { results } = await env.DB.prepare('SELECT * FROM media ORDER BY created_at DESC').all<MediaRow>()
  return results.map(toMedia)
}

export async function storeMedia(
  file: { name: string; type: string; size: number; body: ReadableStream | ArrayBuffer },
  meta: { width?: number | null; height?: number | null; alt?: string | null } = {},
): Promise<MediaItem> {
  const ext = (file.name.split('.').pop() ?? 'bin').toLowerCase().replace(/[^a-z0-9]/g, '')
  const base = slugify(file.name.replace(/\.[^.]+$/, '')).slice(0, 60) || 'file'
  const d = new Date()
  const key = `uploads/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${base}-${crypto.randomUUID().slice(0, 8)}.${ext}`
  await env.MEDIA.put(key, file.body, {
    httpMetadata: { contentType: file.type || 'application/octet-stream', cacheControl: 'public, max-age=31536000, immutable' },
  })
  const row: MediaRow = {
    key,
    filename: file.name,
    content_type: file.type || 'application/octet-stream',
    size: file.size,
    width: meta.width ?? null,
    height: meta.height ?? null,
    alt: meta.alt ?? null,
    created_at: Date.now(),
  }
  await env.DB.prepare(
    'INSERT INTO media (key, filename, content_type, size, width, height, alt, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(row.key, row.filename, row.content_type, row.size, row.width, row.height, row.alt, row.created_at)
    .run()
  return toMedia(row)
}

export async function updateMediaAlt(key: string, alt: string | null) {
  await env.DB.prepare('UPDATE media SET alt = ? WHERE key = ?').bind(alt, key).run()
  return { ok: true }
}

export async function deleteMedia(key: string) {
  await Promise.all([env.MEDIA.delete(key), env.DB.prepare('DELETE FROM media WHERE key = ?').bind(key).run()])
  return { ok: true }
}

export const adminListMedia = createServerFn({ method: 'GET' }).middleware([adminOnly]).handler(listMedia)

export const adminUploadMedia = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator((input: unknown) => {
    if (!(input instanceof FormData)) throw new Error('Expected FormData')
    const file = input.get('file')
    if (!(file instanceof File)) throw new Error('Missing file')
    if (file.size > 25 * 1024 * 1024) throw new Error('File is larger than 25 MB')
    const num = (k: string) => {
      const v = Number(input.get(k))
      return Number.isFinite(v) && v > 0 ? Math.round(v) : null
    }
    return { file, width: num('width'), height: num('height'), alt: (input.get('alt') as string | null) || null }
  })
  .handler(({ data }): Promise<MediaItem> =>
    storeMedia({ name: data.file.name, type: data.file.type, size: data.file.size, body: data.file.stream() }, data),
  )

export const adminUpdateMedia = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ key: z.string(), alt: z.string().max(500).nullable() }))
  .handler(({ data }) => updateMediaAlt(data.key, data.alt))

export const adminDeleteMedia = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ key: z.string() }))
  .handler(({ data }) => deleteMedia(data.key))

// ───────────────────────────── dashboard ─────────────────────────────

export async function dashboardStats(): Promise<DashboardStats> {
  const [counts, top] = await env.DB.batch([
    env.DB.prepare(`SELECT
      (SELECT COUNT(*) FROM posts WHERE status = 'published') AS published,
      (SELECT COUNT(*) FROM posts WHERE status = 'draft') AS draft,
      (SELECT COUNT(*) FROM pages) AS pages,
      (SELECT COUNT(*) FROM projects) AS projects,
      (SELECT COUNT(*) FROM media) AS media,
      (SELECT COALESCE(SUM(count), 0) FROM likes) AS likes,
      (SELECT COALESCE(SUM(count), 0) FROM views) AS views`),
    env.DB.prepare(`SELECT p.slug, p.title, COALESCE(v.count, 0) AS views, COALESCE(l.count, 0) AS likes
      FROM posts p LEFT JOIN views v ON v.slug = p.slug LEFT JOIN likes l ON l.slug = p.slug
      WHERE p.status = 'published' ORDER BY views DESC, likes DESC LIMIT 6`),
  ])
  const c = counts.results[0] as Record<string, number>
  return {
    posts: { published: c.published, draft: c.draft },
    pages: c.pages,
    projects: c.projects,
    media: c.media,
    likes: c.likes,
    views: c.views,
    topPosts: top.results as DashboardStats['topPosts'],
  }
}

export const adminDashboard = createServerFn({ method: 'GET' }).middleware([adminOnly]).handler(dashboardStats)

// Raw page (markdown body) for the admin editor.
export const adminGetPage = createServerFn({ method: 'GET' })
  .middleware([adminOnly])
  .validator(z.object({ slug: z.string() }))
  .handler(({ data }) => getPageRaw(data.slug))

// ───────────────────────────── helpers for the MCP server ─────────────────────────────

export async function getMediaItem(key: string): Promise<MediaItem> {
  const row = await env.DB.prepare('SELECT * FROM media WHERE key = ?').bind(key).first<MediaRow>()
  if (!row) throw new Error(`No media with key "${key}"`)
  return toMedia(row)
}

/** Every tag with the number of posts using it, drafts included. */
export async function listAllTags() {
  const { results } = await env.DB.prepare(
    `SELECT t.slug, t.name, COUNT(pt.post_id) AS count FROM tags t
     LEFT JOIN post_tags pt ON pt.tag_slug = t.slug GROUP BY t.slug ORDER BY count DESC, t.name`,
  ).all<{ slug: string; name: string; count: number }>()
  return results
}
