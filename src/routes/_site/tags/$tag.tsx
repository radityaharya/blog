import { useSuspenseQuery } from '@tanstack/react-query'
import { requireBlog } from '#/lib/blog-gate'
import { Link, createFileRoute } from '@tanstack/react-router'
import { postsQuery, tagsQuery } from '#/lib/queries'
import { buttonVariants } from '#/components/ui/button'
import { EmptyState } from '#/components/site/empty-state'
import { Container } from '#/components/site/layout'
import { PageHeader } from '#/components/site/page-header'
import { PostList } from '#/components/site/post-list'
import { BlogPending } from '#/components/site/pending'

export const Route = createFileRoute('/_site/tags/$tag')({
  beforeLoad: requireBlog,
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
    <Container>
      <PageHeader
        title={`Tagged ${tagName}`}
        description={`${filtered.length} ${filtered.length === 1 ? 'post' : 'posts'}, newest first.`}
      >
        <Link to="/blog" className="ink-link mt-4 inline-block text-sm">
          All posts
        </Link>
      </PageHeader>

      {filtered.length ? (
        <PostList posts={filtered} />
      ) : (
        <EmptyState title="Nothing filed here yet">
          <p>No posts are tagged “{tagName}” right now. Browse everything instead?</p>
          <div className="mt-5 flex justify-center">
            <Link to="/blog" className={buttonVariants({ variant: 'ink' })}>
              All posts
            </Link>
          </div>
        </EmptyState>
      )}
    </Container>
  )
}
