import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { pageQuery } from '#/lib/queries'
import { formatDate } from '#/lib/utils'
import { Container, monoMeta } from '#/components/site/layout'
import { PagePending } from '#/components/site/pending'

const SITE_ORIGIN = 'https://radityaharya.com'

export const Route = createFileRoute('/_site/$slug')({
  loader: ({ params: { slug }, context: { queryClient } }) =>
    queryClient.ensureQueryData(pageQuery(slug)),
  pendingComponent: PagePending,
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [] }
    const page = loaderData
    const title = `${page.title} — Raditya Harya`
    const description = page.seoDescription ?? `Raditya Harya — ${page.title}`
    const canonical = `${SITE_ORIGIN}/${page.slug}`
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:type', content: 'website' },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: canonical },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
      ],
      links: [{ rel: 'canonical', href: canonical }],
    }
  },
  component: CmsPage,
})

function CmsPage() {
  const { slug } = Route.useParams()
  const { data: page } = useSuspenseQuery(pageQuery(slug))

  return (
    <Container>
      <article className="mx-auto mt-12 mb-10 max-w-[680px] md:mt-16">
        <header className="seq mb-10">
          <h1 className="font-display text-[clamp(2.5rem,1.6rem+3.6vw,4rem)] leading-none font-bold tracking-[-0.035em] text-balance">
            {page.title}
          </h1>
          <p className={`mt-4 ${monoMeta}`}>
            Updated <time dateTime={new Date(page.updatedAt).toISOString()}>{formatDate(page.updatedAt)}</time>
          </p>
        </header>
        <div
          className="prose prose-rh rise [--d:200ms]"
          // Markdown is rendered to HTML on the server (src/server/markdown.ts).
          dangerouslySetInnerHTML={{ __html: page.html ?? '' }}
        />
      </article>
    </Container>
  )
}
