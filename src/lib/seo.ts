/**
 * SEO helpers for TanStack Start routes.
 *
 * `seo()` returns a complete `head()` result (`meta` + `links`) with:
 * title template `%s · Raditya Harya`, meta description, canonical URL,
 * Open Graph, Twitter card, and article metadata. Pass a relative `image`
 * (e.g. from `ogImagePath(slug)`) or an absolute URL.
 *
 * Usage in a route (loader must return the entity so `loaderData` is typed):
 *
 * ```ts
 * import { createFileRoute } from '@tanstack/react-router'
 * import { postQuery } from '#/lib/queries'
 * import { seo, ogImagePath, articleJsonLd } from '#/lib/seo'
 *
 * export const Route = createFileRoute('/_site/blog/$slug')({
 *   loader: ({ params, context: { queryClient } }) =>
 *     queryClient.ensureQueryData(postQuery(params.slug)),
 *   head: ({ loaderData: post }) => {
 *     if (!post) return seo({ title: 'Writing', path: '/blog' })
 *     return seo({
 *       title: post.seoTitle ?? post.title,
 *       description: post.seoDescription ?? post.excerpt,
 *       path: `/blog/${post.slug}`,
 *       image: ogImagePath(post.slug),
 *       type: 'article',
 *       publishedTime: post.publishedAt,
 *       modifiedTime: post.updatedAt,
 *       tags: post.tags.map((t) => t.name),
 *       extraJsonLd: [
 *         articleJsonLd({
 *           title: post.title,
 *           description: post.seoDescription ?? post.excerpt,
 *           path: `/blog/${post.slug}`,
 *           image: ogImagePath(post.slug),
 *           publishedTime: post.publishedAt,
 *           modifiedTime: post.updatedAt,
 *           tags: post.tags.map((t) => t.name),
 *         }),
 *       ],
 *     })
 *   },
 *   component: PostPage,
 * })
 * ```
 *
 * Static routes:
 * ```ts
 * head: () => seo({
 *   title: 'Writing',
 *   description: 'Notes on web development, self-hosting and Cloudflare.',
 *   path: '/blog',
 * })
 * ```
 *
 * `__root.tsx` already sets site-wide defaults and Person/WebSite JSON-LD, so
 * routes only need to add `seo()` / JSON-LD entries for route-specific data.
 * Later `meta` entries win over earlier ones for the same name/property in
 * `HeadContent`, and route titles should be passed *without* the site suffix.
 */
import type { AnyRouteMatch } from '@tanstack/react-router'

export const SITE_URL = 'https://radityaharya.com'
export const SITE_NAME = 'Raditya Harya'
export const SITE_TITLE_SUFFIX = ' · Raditya Harya'
export const SITE_DESCRIPTION = 'Raditya Harya: software engineer from Indonesia, writing about the web, self-hosting and automation.'
export const DEFAULT_OG_IMAGE = '/og/home.png'
export const OG_IMAGE_WIDTH = 1200
export const OG_IMAGE_HEIGHT = 630

const SITE_SOCIALS = ['https://github.com/radityaharya', 'https://www.linkedin.com/in/radityaharya', 'https://bsky.app/profile/radityaharya.com']

type MetaList = NonNullable<AnyRouteMatch['meta']>
type LinkList = NonNullable<AnyRouteMatch['links']>

export type SeoType = 'website' | 'article' | 'profile'

export interface SeoOptions {
  /** Page title without the site suffix. The helper appends ` · Raditya Harya`. */
  title?: string | null
  /** Meta description; falls back to the site description. */
  description?: string | null
  /** Absolute URL or site-relative path. Defaults to `/og/home.png`. */
  image?: string | null
  /** Alt text for the share image. Defaults to the title. */
  imageAlt?: string | null
  /** Site-relative path (or absolute URL) used for canonical + `og:url`. */
  path?: string
  type?: SeoType
  /** ISO string or ms epoch. Emits `article:published_time` for articles. */
  publishedTime?: number | string | Date | null
  /** ISO string or ms epoch. Emits `article:modified_time` for articles. */
  modifiedTime?: number | string | Date | null
  /** Article tags; emitted as `article:tag`. */
  tags?: string[]
  /** Adds `robots: noindex, nofollow`. */
  noindex?: boolean
  /** Optional route-specific JSON-LD objects (see `articleJsonLd`). */
  jsonLd?: Record<string, unknown>[]
}

export interface SeoHead {
  meta: MetaList
  links: LinkList
}

/** Site-relative path for a post/page OG image (`/og/<slug>.png`). */
export function ogImagePath(slug: string): string {
  return `/og/${encodeURIComponent(slug)}.png`
}

/** Resolve a site-relative URL/path against the production origin. */
export function absoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl
  return `${SITE_URL}${pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`}`
}

function normalizePath(path = '/'): string {
  if (/^https?:\/\//i.test(path)) return path.replace(/\/+$/, '') || SITE_URL
  const clean = path.split(/[?#]/)[0] || '/'
  const withSlash = clean.startsWith('/') ? clean : `/${clean}`
  return withSlash.length > 1 ? withSlash.replace(/\/+$/, '') : withSlash
}

/** Apply the `%s · Raditya Harya` title template (avoiding double suffixes). */
export function formatTitle(title?: string | null): string {
  const clean = title?.replace(/\s+/g, ' ').trim()
  if (!clean || clean === SITE_NAME) return SITE_NAME
  if (clean.includes(SITE_TITLE_SUFFIX) || clean.endsWith(`— ${SITE_NAME}`) || clean.endsWith(`- ${SITE_NAME}`)) {
    return clean
  }
  return `${clean}${SITE_TITLE_SUFFIX}`
}

function toIso(value: number | string | Date | null | undefined): string | null {
  if (value === null || value === undefined) return null
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** Build a TanStack `head()` result for a route. */
export function seo(options: SeoOptions = {}): SeoHead {
  const { title, description, image, imageAlt, path = '/', type = 'website', publishedTime, modifiedTime, tags, noindex = false, jsonLd } = options

  const fullTitle = formatTitle(title)
  const desc = description?.replace(/\s+/g, ' ').trim() || SITE_DESCRIPTION
  const canonical = absoluteUrl(normalizePath(path))
  const imageUrl = absoluteUrl(image || DEFAULT_OG_IMAGE)
  const alt = imageAlt?.trim() || (title ? formatTitle(title) : `${SITE_NAME} — software engineer`)

  const meta: MetaList = [
    { title: fullTitle },
    { name: 'description', content: desc },
    { property: 'og:type', content: type },
    { property: 'og:site_name', content: SITE_NAME },
    { property: 'og:title', content: fullTitle },
    { property: 'og:description', content: desc },
    { property: 'og:url', content: canonical },
    { property: 'og:image', content: imageUrl },
    { property: 'og:image:width', content: String(OG_IMAGE_WIDTH) },
    { property: 'og:image:height', content: String(OG_IMAGE_HEIGHT) },
    { property: 'og:image:alt', content: alt },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: fullTitle },
    { name: 'twitter:description', content: desc },
    { name: 'twitter:image', content: imageUrl },
    { name: 'twitter:image:alt', content: alt }
  ]

  if (noindex) meta.push({ name: 'robots', content: 'noindex, nofollow' })

  if (type === 'article') {
    const published = toIso(publishedTime)
    const modified = toIso(modifiedTime)
    if (published) meta.push({ property: 'article:published_time', content: published })
    if (modified) meta.push({ property: 'article:modified_time', content: modified })
    for (const tag of tags ?? []) {
      if (tag.trim()) meta.push({ property: 'article:tag', content: tag.trim() })
    }
  }

  for (const ld of jsonLd ?? []) {
    const entry: Record<string, unknown> = { 'script:ld+json': ld }
    meta.push(entry as never)
  }

  const links: LinkList = [{ rel: 'canonical', href: canonical }]
  return { meta, links }
}

// ───────────────────────────── JSON-LD ─────────────────────────────

/** Person schema for the site owner. */
export function personJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    '@id': `${SITE_URL}/#person`,
    name: SITE_NAME,
    url: SITE_URL,
    image: absoluteUrl('/icon-512.png'),
    jobTitle: 'Software engineer',
    description: SITE_DESCRIPTION,
    sameAs: SITE_SOCIALS
  }
}

/** WebSite schema for the root URL. */
export function websiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    name: SITE_NAME,
    url: SITE_URL,
    description: SITE_DESCRIPTION,
    inLanguage: 'en',
    author: { '@id': `${SITE_URL}/#person` },
    publisher: { '@id': `${SITE_URL}/#person` }
  }
}

export interface ArticleJsonLdInput {
  title: string
  description?: string | null
  path: string
  image?: string | null
  publishedTime?: number | string | Date | null
  modifiedTime?: number | string | Date | null
  tags?: string[]
  words?: number
}

/** BlogPosting schema for a post page. */
export function articleJsonLd(input: ArticleJsonLdInput) {
  const url = absoluteUrl(normalizePath(input.path))
  const image = absoluteUrl(input.image || DEFAULT_OG_IMAGE)
  const published = toIso(input.publishedTime)
  const modified = toIso(input.modifiedTime)
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    '@id': `${url}#article`,
    headline: input.title,
    description: input.description?.trim() || SITE_DESCRIPTION,
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    image: [image],
    ...(published ? { datePublished: published } : {}),
    ...(modified ? { dateModified: modified } : {}),
    ...(input.tags?.length ? { keywords: input.tags.join(', ') } : {}),
    ...(input.words ? { wordCount: input.words } : {}),
    author: { '@id': `${SITE_URL}/#person` },
    publisher: { '@id': `${SITE_URL}/#person` },
    inLanguage: 'en'
  }
}

/** WebPage schema for standalone pages (about, contact, now…). */
export function pageJsonLd(input: { title: string; description?: string | null; path: string }) {
  const url = absoluteUrl(normalizePath(input.path))
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': url,
    name: input.title,
    description: input.description?.trim() || SITE_DESCRIPTION,
    url,
    isPartOf: { '@id': `${SITE_URL}/#website` },
    about: { '@id': `${SITE_URL}/#person` },
    inLanguage: 'en'
  }
}

/** BreadcrumbList schema helper. */
export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: absoluteUrl(normalizePath(item.path))
    }))
  }
}
