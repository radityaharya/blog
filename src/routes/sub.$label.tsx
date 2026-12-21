import { createFileRoute, notFound } from '@tanstack/react-router'
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query'
import { getPageBySubdomain } from '#/server/fns/site'
import { ThemeToggle } from '#/components/theme-toggle'
import { Container, Monogram } from '#/components/site/layout'
import { PagePending } from '#/components/site/pending'
import { qk } from '#/lib/queries'
import { ROOT_DOMAIN } from '#/lib/subdomain'
import { ogImagePath, pageJsonLd, seo } from '#/lib/seo'
import { formatDate } from '#/lib/utils'

/**
 * Internal route behind `<label>.radityaharya.com/` (see the `rewrite` in router.tsx).
 * A standalone product page: no site navigation, just the page and a way back.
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
    return seo({
      title: loaderData.title,
      description: loaderData.seoDescription,
      path,
      image: ogImagePath(loaderData.slug),
      jsonLd: [pageJsonLd({ title: loaderData.title, description: loaderData.seoDescription, path })],
    })
  },
  component: SubdomainPage,
})

function SubdomainPage() {
  const { label } = Route.useParams()
  const { data: page } = useSuspenseQuery(subdomainPageQuery(label))

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border">
        <Container className="flex h-16 items-center gap-4">
          <a href={`https://${ROOT_DOMAIN}`} aria-label="Raditya Harya, home" className="flex items-center gap-2.5 text-foreground no-underline">
            <Monogram size={28} />
            <b className="font-display text-[17px] font-bold tracking-[-0.02em]">{page.title}</b>
          </a>
          <span className="flex-1" />
          <ThemeToggle />
        </Container>
      </header>

      <main id="main" className="flex-1 pb-24">
        <Container>
          <article className="mx-auto mt-12 mb-10 max-w-[680px] md:mt-16">
            <header className="seq mb-10">
              <h1 className="font-display text-[clamp(2.5rem,1.6rem+3.6vw,4rem)] leading-none font-bold tracking-[-0.035em] text-balance">
                {page.title}
              </h1>
            </header>
            <div
              className="prose prose-rh rise [--d:200ms]"
              // Markdown is rendered to HTML on the server (src/server/markdown.ts).
              dangerouslySetInnerHTML={{ __html: page.html ?? '' }}
            />
          </article>
        </Container>
      </main>

      <footer className="border-t border-border">
        <Container className="flex flex-wrap items-center gap-x-4 gap-y-2 py-8 text-sm text-muted-foreground">
          <span>
            Updated <time dateTime={new Date(page.updatedAt).toISOString()}>{formatDate(page.updatedAt)}</time>
          </span>
          <span className="flex-1" />
          <a href={`https://${ROOT_DOMAIN}`} className="text-muted-foreground no-underline transition-colors hover:text-foreground">
            By Raditya Harya
          </a>
        </Container>
      </footer>
    </div>
  )
}
