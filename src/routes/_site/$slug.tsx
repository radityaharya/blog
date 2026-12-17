import { createFileRoute } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { pageQuery } from '#/lib/queries'
import { formatDate } from '#/lib/utils'
import { PagePending } from '#/components/site/skeletons'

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
    <article className="mt-8 mb-10 sm:mt-10">
      <header className="mb-8 sm:mb-10">
        <h1 className="font-display text-[clamp(2.3rem,1.05rem+5vw,4rem)] leading-[1.02] font-normal tracking-[-0.025em] text-balance">
          {page.title}
        </h1>
        <div className="mt-4 flex items-center gap-3">
          <span className="h-1.5 w-12 rotate-[-1deg] rounded-full border-2 border-line bg-accent" aria-hidden />
          <p className="font-mono text-xs font-bold text-text-3">
            Updated <time dateTime={new Date(page.updatedAt).toISOString()}>{formatDate(page.updatedAt)}</time>
          </p>
        </div>
      </header>
      <div
        className="prose prose-rh"
        // Markdown is rendered to HTML on the server (src/server/markdown.ts).
        dangerouslySetInnerHTML={{ __html: page.html ?? '' }}
      />
    </article>
  )
}
