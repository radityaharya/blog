// Input schemas shared by the admin server functions and the MCP tools. Kept apart from the functions so zod stays off the client.
import { z } from 'zod'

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

export const postInput = z.object({
  id: z.string().optional().describe('Post id. Omit to create a new post; pass an existing id to overwrite that post.'),
  slug: z
    .string()
    .max(200)
    .optional()
    .describe('URL slug, e.g. "my-first-post" (lowercased and cleaned automatically). Defaults to a slug made from the title. Must be unique.'),
  title: z.string().min(1).max(300).describe('Post title, shown as the page heading and in lists.'),
  excerpt: z.string().max(500).nullable().optional().describe('One or two sentence summary shown in lists and link previews. Null clears it.'),
  body: z.string().max(500_000).describe('Post content as markdown. Fenced code blocks are syntax-highlighted. "## " headings build the table of contents.'),
  coverKey: z
    .string()
    .nullable()
    .optional()
    .describe('Media `key` of the cover image (from list_media or upload_media), e.g. "uploads/2026/12/cover-ab12cd34.png". Null removes the cover.'),
  status: z.enum(['draft', 'published']).describe('"draft" is hidden from the public site; "published" is live. Publishing sets the publish date if none exists.'),
  featured: z.boolean().default(false).describe('Pin the post as featured.'),
  seoTitle: z.string().max(200).nullable().optional().describe('Overrides the <title> tag. Null falls back to the post title.'),
  seoDescription: z.string().max(300).nullable().optional().describe('Meta description for search results. Null falls back to the excerpt.'),
  publishedAt: z.number().nullable().optional().describe('Publish date as a Unix timestamp in milliseconds. Leave unset to keep the current date or use now on first publish.'),
  tags: z.array(z.string().min(1).max(60)).max(30).default([]).describe('Tag names, e.g. ["Cloudflare", "Docker"]. Replaces the full tag list. New tags are created automatically.'),
})
