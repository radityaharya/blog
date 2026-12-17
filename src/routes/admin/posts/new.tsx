import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Sticker } from '#/components/sticker'
import { Button, buttonVariants } from '#/components/ui/button'
import { errorMessage } from '#/components/admin/utils'
import { adminPostQuery, qk } from '#/lib/queries'
import { adminSavePost } from '#/server/fns/posts'

export const Route = createFileRoute('/admin/posts/new')({
  head: () => ({ meta: [{ title: 'New post · Admin' }] }),
  component: NewPost,
})

function NewPost() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const startedRef = useRef(false)
  const [error, setError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: () => {
      const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
      return adminSavePost({
        data: {
          title: 'Untitled post',
          slug: `draft-${stamp}`,
          excerpt: null,
          body: '',
          coverKey: null,
          status: 'draft',
          featured: false,
          seoTitle: null,
          seoDescription: null,
          publishedAt: null,
          tags: [],
        },
      })
    },
  })

  const createDraft = useCallback(() => {
    setError(null)
    mutation
      .mutateAsync()
      .then(async (res) => {
        queryClient.setQueryData(adminPostQuery(res.id).queryKey, {
          id: res.id,
          slug: res.slug,
          title: 'Untitled post',
          excerpt: null,
          body: '',
          coverKey: null,
          status: 'draft',
          featured: false,
          seoTitle: null,
          seoDescription: null,
          publishedAt: null,
          createdAt: res.updatedAt,
          updatedAt: res.updatedAt,
          tags: [],
        })
        await queryClient.invalidateQueries({
          queryKey: qk.admin,
          predicate: (query) => !(query.queryKey[1] === 'post' && query.queryKey[2] === res.id),
        })
        navigate({ to: '/admin/posts/$id', params: { id: res.id }, replace: true })
      })
      .catch((err) => setError(errorMessage(err)))
    // mutation identity is stable enough; guarded by startedRef
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate, queryClient])

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    createDraft()
  }, [createDraft])

  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-md flex-col items-center justify-center gap-4 px-4 py-10 text-center">
      {error ? (
        <>
          <Sticker name="mascot-confused" className="w-36" />
          <h1 className="font-display text-2xl">Couldn&rsquo;t create the draft</h1>
          <p className="text-sm text-text-2">{error}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              variant="primary"
              onClick={() => {
                startedRef.current = true
                createDraft()
              }}
            >
              <RefreshCw />
              Try again
            </Button>
            <Link to="/admin/posts" className={buttonVariants({ variant: 'default' })}>
              Back to posts
            </Link>
          </div>
        </>
      ) : (
        <>
          <Sticker name="mascot-writing" className="w-40" />
          <h1 className="font-display text-2xl">Starting a fresh draft…</h1>
          <p className="text-sm text-text-2">Setting up a blank post so nothing gets lost.</p>
        </>
      )}
    </div>
  )
}
