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
  /** Label of `<subdomain>.radityaharya.com`, which serves this page at its root. */
  subdomain: string | null
  /** Branding and layout used when the page is served on its own subdomain. */
  site: PageSite
  updatedAt: number
}

/** A page served on `<subdomain>.radityaharya.com` is its own small site; empty strings fall back to the page's title and description. */
export interface PageSite {
  /** Name in the header and footer. Empty uses the page title. */
  brand: string
  /** Media key (or URL) of a logo. Null shows a lime tile with the brand's first letter. */
  logoKey: string | null
  /** Small label above the hero headline. */
  badge: string
  /** Show the lime hero panel. When off, the page title is a plain heading. */
  hero: boolean
  /** Hero headline. Empty uses the page title. */
  heroTitle: string
  /** Hero paragraph. Empty uses the page's SEO description. */
  heroBody: string
  primaryCta: SocialLink
  secondaryCta: SocialLink
  /** Links in the header. Use `#heading-id` to jump to a section of the page. */
  nav: SocialLink[]
  /** Footer line. Empty shows "© <year> <brand>". */
  footerText: string
  footerLinks: SocialLink[]
  /** Show a small "Made by Raditya Harya" link in the footer. */
  attribution: boolean
  /** Show the light/dark switch. */
  themeToggle: boolean
}

export const DEFAULT_PAGE_SITE: PageSite = {
  brand: '',
  logoKey: null,
  badge: '',
  hero: true,
  heroTitle: '',
  heroBody: '',
  primaryCta: { label: '', href: '' },
  secondaryCta: { label: '', href: '' },
  nav: [],
  footerText: '',
  footerLinks: [],
  attribution: false,
  themeToggle: true,
}

export interface Project {
  id: string
  slug: string
  name: string
  /** Case-study markdown; split on `## ` headings on the project page. */
  body: string
  /** Has a write-up. Public lists carry this instead of the body. */
  caseStudy: boolean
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

export interface ProjectDetail extends Project {
  sections: { title: string | null; html: string }[]
  next: Pick<Project, 'slug' | 'name'> | null
  githubUrl: string | null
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
  /** GitHub only: kept out of the public account list. Its numbers still count. */
  hidden: boolean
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
  /** The two hero buttons. An empty label hides the button. */
  heroPrimaryCta: SocialLink
  heroSecondaryCta: SocialLink
  location: string
  email: string
  socials: SocialLink[]
  now: string
  /** Show the blog (list, posts, tags, RSS) on the public site. */
  blogEnabled: boolean
  /** Show other visitors' live cursors on public pages. */
  cursorsEnabled: boolean
  /** Record page views (IP, place, device) for the Visitors page. */
  trackingEnabled: boolean
}

export interface AboutLink {
  label: string
  href: string
}

export const ABOUT_ICONS = ['layout', 'server', 'zap', 'smartphone', 'code', 'cloud', 'terminal', 'database'] as const
export const ABOUT_TONES = ['aqua', 'brand', 'lilac', 'peach'] as const

/** Everything on /about. Stored as one JSON document; every string is editable in the admin. */
export interface AboutContent {
  seoTitle: string
  seoDescription: string
  badge: string
  headline: string
  /** Markdown */
  intro: string
  primaryCta: AboutLink
  secondaryCta: AboutLink
  facts: { label: string; value: string }[]
  whatTitle: string
  what: { icon: (typeof ABOUT_ICONS)[number]; tone: (typeof ABOUT_TONES)[number]; title: string; body: string }[]
  experienceTitle: string
  experience: { period: string; role: string; org: string }[]
  toolsTitle: string
  tools: string[]
}

export interface AboutPageData extends AboutContent {
  introHtml: string
}

export interface NowPlaying {
  isPlaying: boolean
  title: string
  artist: string
  album?: string
  /** Epoch ms the last track was played; null while playing. */
  playedAt?: number | null
  url: string
  image: string | null
}

export interface SpotifyTop {
  artists: { name: string; url: string; image: string | null; genre: string | null }[]
  tracks: { title: string; artist: string; album?: string; url: string; image: string | null }[]
  genres: { name: string; count: number }[]
  /** How many top artists the genre counts were taken from. */
  sample?: number
}

export interface ListeningPeriod {
  ms: number
  plays: number
  /** Calendar days it covers, for the daily average. */
  days: number
  artist: { name: string; ms: number } | null
  track: { title: string; artist: string; plays: number } | null
  /** `day` is YYYY-MM-DD in Jakarta time, like every date here. */
  busiest: { day: string; ms: number } | null
}

export interface SpotifyListening {
  /** The first logged day, YYYY-MM-DD: `all` counts from here. */
  since: string
  all: ListeningPeriod
  /** The last twelve calendar months at most, oldest first. `month` is YYYY-MM. */
  months: (ListeningPeriod & { month: string })[]
}

export interface TokenCounts {
  total: number
  /** Input that was not read from cache. */
  input: number
  cached: number
  /** Includes reasoning. */
  output: number
  reasoning: number
  /** Value at public API list prices, not what was paid. */
  usd: number
}

export interface UsagePeriod {
  totals: TokenCounts
  activeDays: number
  busiest: { day: string; tokens: number } | null
  models: ({ name: string } & TokenCounts)[]
}

/** Tokens through the owner's AI proxy. */
export interface AiUsage {
  /** When the totals were read, epoch ms. */
  at: number
  /** The day `today` stands for, YYYY-MM-DD in `timeZone`. */
  day: string
  timeZone: string
  /** Average tokens a day over the last 7 full days. */
  perDay: number
  /** First day with data, YYYY-MM-DD. */
  since: string | null
  all: UsagePeriod
  /** Null when the running totals at its start are not known. */
  month: UsagePeriod | null
  today: UsagePeriod | null
}

export const ASK_CF_MODEL = '@cf/openai/gpt-oss-20b'

/** Settings for the Ask box, as the admin sees them. The API key itself never leaves the server. */
export interface AskState {
  enabled: boolean
  provider: 'cloudflare' | 'openai'
  cfModel: string
  url: string
  model: string
  hasKey: boolean
  /** Extra facts the owner wants it to know. */
  notes: string
  /** Questions a day, across all visitors. */
  dailyLimit: number
  askedToday: number
}

export interface AskMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface AiUsageState {
  connected: boolean
  url: string
  shown: boolean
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

export interface VisitRow {
  id: number
  at: number
  host: string
  path: string
  referrer: string | null
  ip: string | null
  country: string | null
  region: string | null
  city: string | null
  lat: number | null
  lon: number | null
  tz: string | null
  asn: number | null
  org: string | null
  colo: string | null
  lang: string | null
  browser: string | null
  os: string | null
  device: string | null
  bot: number
}

export interface VisitCount {
  label: string | null
  n: number
}

export interface VisitStats {
  days: number
  views: number
  visitors: number
  /** Distinct visitors in the last five minutes. */
  live: number
  series: { day: number; n: number }[]
  paths: VisitCount[]
  countries: VisitCount[]
  cities: VisitCount[]
  referrers: VisitCount[]
  browsers: VisitCount[]
  devices: VisitCount[]
  recent: VisitRow[]
}

export interface FormSubmission {
  id: string
  /** The `id` of the `::form` block that sent it. */
  form: string
  /** Slug of the page it was sent from. */
  page: string | null
  name: string | null
  email: string | null
  message: string | null
  read: boolean
  createdAt: number
}
