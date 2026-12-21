import { createFileRoute, notFound } from '@tanstack/react-router'
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query'
import { getPageBySubdomain } from '#/server/fns/site'
import { mediaUrl } from '#/server/media-url'
import { ThemeToggle } from '#/components/theme-toggle'
import { Hero } from '#/components/site/hero'
import { Arrow, Container } from '#/components/site/layout'
import { PagePending } from '#/components/site/pending'
import { buttonVariants } from '#/components/ui/button'
import { qk } from '#/lib/queries'
import { ROOT_DOMAIN } from '#/lib/subdomain'
import { ogImagePath, pageJsonLd, seo } from '#/lib/seo'
import type { Page, PageSite } from '#/lib/types'
import { Prose } from '#/components/site/prose'
import { Beacon } from '#/components/site/beacon'

/**
 * Internal route behind `<label>.radityaharya.com/` (see the `rewrite` in router.tsx).
 * The page is its own small site: brand, header links, optional lime hero, footer. All of it comes from `page.site`.
 */
const subdomainPageQuery = (label: string) =>
  queryOptions({
    queryKey: [...qk.content, 'subdomain', label],
    queryFn: async () => {
      const page = await getPageBySubdomain({ data: { subdomain: label } })
      if (!page) throw notFound()
      return page
    },
  })

export const Route = createFileRoute('/sub/$label')({
  loader: ({ params: { label }, context: { queryClient } }) => queryClient.ensureQueryData(subdomainPageQuery(label)),
  pendingComponent: PagePending,
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [] }
    const path = `https://${params.label}.${ROOT_DOMAIN}`
    const title = loaderData.site.brand || loaderData.title
    const description = loaderData.seoDescription ?? (loaderData.site.heroBody || null)
    return seo({
      title,
      description,
      path,
      image: ogImagePath(loaderData.slug),
      jsonLd: [pageJsonLd({ title, description, path })],
    })
  },
  component: SubdomainPage,
})

/** `#section` and absolute URLs stay as written; a `/path` means a page on the main site. */
function resolveHref(href: string) {
  return href.startsWith('/') ? `https://${ROOT_DOMAIN}${href}` : href
}

function SiteLink({ href, children, ...props }: { href: string } & React.ComponentProps<'a'>) {
  const to = resolveHref(href)
  const external = /^https?:/i.test(to)
  return (
    <a href={to} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...props}>
      {children}
    </a>
  )
}

function Mark({ site, name, size }: { site: PageSite; name: string; size: number }) {
  const src = mediaUrl(site.logoKey)
  if (src) return <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-[7px] object-cover" style={{ width: size, height: size }} />
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-[7px] bg-brand font-display font-bold text-brand-foreground"
      style={{ width: size, height: size, fontSize: size * 0.55 }}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  )
}

const navLink =
  'rounded-xs text-sm font-medium text-muted-foreground no-underline transition-colors duration-[var(--duration-fast)] hover:text-foreground'

function SubdomainPage() {
  const { label } = Route.useParams()
  const { data: page } = useSuspenseQuery(subdomainPageQuery(label))
  const site = page.site
  const brand = site.brand || page.title
  const heroTitle = site.heroTitle || page.title
  const heroBody = site.heroBody || page.seoDescription || ''

  return (
    <div className="flex min-h-dvh flex-col">
      <Beacon />
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <Container className="flex h-16 items-center gap-6">
          <a href="#top" aria-label={`${brand}, top`} className="flex items-center gap-2.5 text-foreground no-underline">
            <Mark site={site} name={brand} size={30} />
            <b className="font-display text-[17px] font-bold tracking-[-0.02em]">{brand}</b>
          </a>
          <span className="flex-1" />
          {site.nav.length ? (
            <nav aria-label="Main" className="hidden items-center gap-6 md:flex">
              {site.nav.filter((l) => l.label).map((l) => (
                <SiteLink key={l.label + l.href} href={l.href} className={navLink}>
                  {l.label}
                </SiteLink>
              ))}
            </nav>
          ) : null}
          <div className="flex items-center gap-1.5">
            {site.themeToggle ? <ThemeToggle /> : null}
            {site.primaryCta.label ? (
              <SiteLink href={site.primaryCta.href} className={buttonVariants({ variant: 'ink', size: 'sm', className: 'hidden sm:inline-flex' })}>
                {site.primaryCta.label}
              </SiteLink>
            ) : null}
          </div>
        </Container>
        {site.nav.length ? (
          <nav aria-label="Main, small screens" className="border-t border-border md:hidden">
            <Container className="flex gap-5 overflow-x-auto py-2.5">
              {site.nav.filter((l) => l.label).map((l) => (
                <SiteLink key={l.label + l.href} href={l.href} className={`${navLink} shrink-0`}>
                  {l.label}
                </SiteLink>
              ))}
            </Container>
          </nav>
        ) : null}
      </header>

      <main id="top" tabIndex={-1} className="flex-1 pb-24 outline-hidden">
        <Container className={site.hero ? 'pt-6' : undefined}>
          {site.hero ? (
            <Hero badge={site.badge} title={heroTitle} body={heroBody}>
              {site.primaryCta.label ? (
                <SiteLink href={site.primaryCta.href} className={buttonVariants({ variant: 'onLime', size: 'lg' })}>
                  {site.primaryCta.label}
                  <Arrow className="text-[#C9F25D]" />
                </SiteLink>
              ) : null}
              {site.secondaryCta.label ? (
                <SiteLink href={site.secondaryCta.href} className={buttonVariants({ variant: 'onLimeGhost', size: 'lg' })}>
                  {site.secondaryCta.label}
                </SiteLink>
              ) : null}
            </Hero>
          ) : null}

          <article className="mx-auto mt-12 mb-10 max-w-[680px] md:mt-16">
            {site.hero ? null : (
              <header className="seq mb-10">
                {site.badge ? (
                  <span className="mb-4 inline-flex h-[22px] items-center rounded-xs bg-primary px-2 text-[11.5px] font-semibold text-primary-foreground">
                    {site.badge}
                  </span>
                ) : null}
                <h1 className="font-display text-[clamp(2.5rem,1.6rem+3.6vw,4rem)] leading-none font-bold tracking-[-0.035em] text-balance">
                  {heroTitle}
                </h1>
              </header>
            )}
            {/* Markdown is rendered to HTML on the server (src/server/markdown.ts). */}
            <Prose
              html={page.html ?? ''}
              page={page.slug}
              className="prose prose-rh rise [--d:200ms] [&_h2]:scroll-mt-24 [&_h3]:scroll-mt-24"
            />
          </article>
        </Container>
      </main>

      <SiteFooter page={page} brand={brand} />
    </div>
  )
}

function SiteFooter({ page, brand }: { page: Page; brand: string }) {
  const { site } = page
  const link = 'text-muted-foreground no-underline transition-colors hover:text-foreground'
  return (
    <footer className="border-t border-border">
      <Container className="flex flex-col gap-4 py-10 text-sm md:flex-row md:items-center md:gap-6">
        <div className="flex items-center gap-3">
          <Mark site={site} name={brand} size={24} />
          <span className="text-muted-foreground">{site.footerText || `© ${new Date().getFullYear()} ${brand}`}</span>
        </div>
        <span className="hidden flex-1 md:block" />
        <ul className="flex flex-wrap gap-x-6 gap-y-2">
          {site.footerLinks.filter((l) => l.label).map((l) => (
            <li key={l.label + l.href}>
              <SiteLink href={l.href} className={link}>
                {l.label}
              </SiteLink>
            </li>
          ))}
          {site.attribution ? (
            <li>
              <a href={`https://${ROOT_DOMAIN}`} className={link}>
                Made by Raditya Harya
              </a>
            </li>
          ) : null}
        </ul>
      </Container>
    </footer>
  )
}
