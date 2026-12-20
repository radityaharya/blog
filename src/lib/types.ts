// Shared DTOs between server functions and UI. Keep these serializable.

export type PostStatus = 'draft' | 'published'

export interface Tag {
  slug: string
  name: string
  count?: number
}

export interface PostSummary {
  id: string
  slug: string
  title: string
  excerpt: string | null
  coverUrl: string | null
  status: PostStatus
  featured: boolean
  readingMinutes: number
  publishedAt: number | null
  updatedAt: number
  tags: Tag[]
}

export interface TocItem {
  id: string
  text: string
  depth: number
}

export interface PostDetail extends PostSummary {
  html: string
  toc: TocItem[]
  seoTitle: string | null
  seoDescription: string | null
  likes: number
  views: number
  prev: Pick<PostSummary, 'slug' | 'title'> | null
  next: Pick<PostSummary, 'slug' | 'title'> | null
}

/** Raw editable post for the CMS. */
export interface PostEditable {
  id: string
  slug: string
  title: string
  excerpt: string | null
  body: string
  coverKey: string | null
  status: PostStatus
  featured: boolean
  seoTitle: string | null
  seoDescription: string | null
  publishedAt: number | null
  createdAt: number
  updatedAt: number
  tags: string[]
}

export interface PostRevision {
  id: number
  title: string
  createdAt: number
  bodyPreview: string
}

export interface Page {
  slug: string
  title: string
  body: string
  html?: string
  seoDescription: string | null
  showInNav: boolean
  navOrder: number
  updatedAt: number
}

export interface Project {
  id: string
  name: string
  repo: string | null
  url: string | null
  description: string | null
  coverUrl: string | null
  coverKey: string | null
  featured: boolean
  hidden: boolean
  sortOrder: number
  // merged from GitHub when repo is set
  stars?: number
  language?: string | null
  topics?: string[]
  pushedAt?: string | null
}

export interface GithubRepo {
  name: string
  fullName: string
  description: string | null
  url: string
  homepage: string | null
  stars: number
  language: string | null
  topics: string[]
  pushedAt: string
  isFork: boolean
  isArchived: boolean
}

export interface ActivityDay {
  date: string // YYYY-MM-DD
  count: number
}

/** Aggregated across every connected GitHub account. */
export interface GithubStats {
  accounts: { login: string; avatarUrl: string | null }[]
  totals: {
    contributions: number
    commits: number
    pullRequests: number
    issues: number
    reviews: number
    repos: number
    stars: number
    followers: number
  }
  days: ActivityDay[]
  languages: { name: string; color: string | null; size: number; share: number }[]
}

export interface IntegrationAccount {
  id: string
  provider: 'github' | 'spotify'
  login: string
  name: string | null
  avatarUrl: string | null
  connectedAt: number
}

export interface IntegrationsState {
  github: { configured: boolean; accounts: IntegrationAccount[]; usingEnvToken: boolean }
  spotify: { configured: boolean; account: IntegrationAccount | null }
}

export interface MediaItem {
  key: string
  url: string
  filename: string
  contentType: string
  size: number
  width: number | null
  height: number | null
  alt: string | null
  createdAt: number
}

export interface SocialLink {
  label: string
  href: string
}

export interface SiteSettings {
  name: string
  tagline: string
  heroTitle: string
  heroBody: string
  location: string
  email: string
  socials: SocialLink[]
  now: string
  /** Show the blog (list, posts, tags, RSS) on the public site. */
  blogEnabled: boolean
}

export interface NowPlaying {
  isPlaying: boolean
  title: string
  artist: string
  url: string
  image: string | null
}

export interface DashboardStats {
  posts: { published: number; draft: number }
  pages: number
  projects: number
  media: number
  likes: number
  views: number
  topPosts: { slug: string; title: string; views: number; likes: number }[]
}
