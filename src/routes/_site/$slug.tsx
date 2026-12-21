import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { pageQuery } from '#/lib/queries'
import { formatDate } from '#/lib/utils'
import { Container, monoMeta } from '#/components/site/layout'
import { PagePending } from '#/components/site/pending'
import { seo, ogImagePath, pageJsonLd } from '#/lib/seo'
import { Prose } from '#/components/site/prose'

export const Route = createFileRoute('/_site/$slug')({
  loader: ({ params: { slug }, context: { queryClient } }) =>
    queryClient.ensureQueryData(pageQuery(slug)),
  pendingComponent: PagePending,
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [] }
    const page = loaderData
    const path = `/${page.slug}`
    return seo({
      title: page.title,
      description: page.seoDescription,
      path,
      image: ogImagePath(page.slug),
      jsonLd: [pageJsonLd({ title: page.title, description: page.seoDescription, path })],
    })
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
        {/* Markdown is rendered to HTML on the server (src/server/markdown.ts). */}
        <Prose html={page.html ?? ''} page={page.slug} className="prose prose-rh rise [--d:200ms]" />
      </article>
    </Container>
  )
}
