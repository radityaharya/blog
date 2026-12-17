import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { postsQuery, tagsQuery } from '#/lib/queries'
import { buttonVariants } from '#/components/ui/button'
import { EmptyState } from '#/components/site/empty-state'
import { PageHeader, StickerWord } from '#/components/site/page-header'
import { PostList } from '#/components/site/post-list'
import { BlogPending } from '#/components/site/skeletons'

export const Route = createFileRoute('/_site/tags/$tag')({
  loader: async ({ params, context: { queryClient } }) => {
    const [, tags] = await Promise.all([
      queryClient.ensureQueryData(postsQuery()),
      queryClient.ensureQueryData(tagsQuery()),
    ])
    const name = tags.find((tag) => tag.slug === params.tag)?.name ?? params.tag.replace(/-/g, ' ')
    return { name }
  },
  pendingComponent: BlogPending,
  head: ({ loaderData }) => {
    const name = loaderData?.name ?? 'tag'
    const title = `Posts tagged ${name} — Raditya Harya`
    return {
      meta: [
        { title },
        { name: 'description', content: `Every post on radityaharya.com filed under ${name}, newest first.` },
        { property: 'og:title', content: title },
      ],
    }
  },
  component: TagPage,
})

function TagPage() {
  const { tag } = Route.useParams()
  const { data: posts } = useSuspenseQuery(postsQuery())
  const { data: tags } = useSuspenseQuery(tagsQuery())
  const tagName = tags.find((item) => item.slug === tag)?.name ?? tag.replace(/-/g, ' ')
  const filtered = posts.filter((post) => post.tags.some((item) => item.slug === tag))

  return (
    <>
      <PageHeader
        title={
          <>
            Posts tagged <StickerWord tone="pink" wrap>{tagName}</StickerWord>
          </>
        }
        description="Every post filed under this tag, newest first."
        sticker="mascot-reading"
      >
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <p className="flex items-center gap-2 text-sm font-bold text-text-2">
            <span className="tile-sm inline-block rotate-[-3deg] rounded-md bg-yellow px-2 py-0.5 font-mono text-sm font-bold">
              {filtered.length}
            </span>
            {filtered.length === 1 ? 'post' : 'posts'}
          </p>
          <Link to="/blog" className="ink-link text-sm">
            All posts
          </Link>
        </div>
      </PageHeader>

      {filtered.length ? (
        <PostList posts={filtered} />
      ) : (
        <EmptyState title="Nothing filed here yet">
          <p>No posts are tagged “{tagName}” right now. Browse everything instead?</p>
          <div className="mt-5 flex justify-center">
            <Link to="/blog" className={buttonVariants({ variant: 'primary' })}>
              All posts
            </Link>
          </div>
        </EmptyState>
      )}
    </>
  )
}
