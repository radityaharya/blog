import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage } from '#/components/admin/utils'
import { Sticker } from '#/components/sticker'
import { Button, buttonVariants } from '#/components/ui/button'
import { adminPageQuery, qk } from '#/lib/queries'
import type { Page } from '#/lib/types'
import { adminListPages, adminSavePage } from '#/server/fns/site'

export const Route = createFileRoute('/admin/pages/new')({
  head: () => ({ meta: [{ title: 'New page · Admin' }] }),
  component: NewPage,
})

function NewPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const startedRef = useRef(false)
  const [error, setError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: async () => {
      const existing = await adminListPages()
      const taken = new Set(existing.map((p) => p.slug))
      let n = 1
      while (taken.has(`untitled-${n}`)) n++
      const slug = `untitled-${n}`
      const navOrder = existing.reduce((max, p) => Math.max(max, p.navOrder + 1), 0)
      const res = await adminSavePage({
        data: {
          slug,
          title: 'Untitled page',
          body: '',
          seoDescription: null,
          showInNav: false,
          navOrder,
        },
      })
      return { slug: res.slug, navOrder }
    },
  })

  const createPage = useCallback(() => {
    setError(null)
    mutation
      .mutateAsync()
      .then(({ slug, navOrder }) => {
        const page: Page = {
          slug,
          title: 'Untitled page',
          body: '',
          seoDescription: null,
          showInNav: false,
          navOrder,
          updatedAt: Date.now(),
        }
        queryClient.setQueryData(adminPageQuery(slug).queryKey, page)
        void navigate({ to: '/admin/pages/$slug', params: { slug }, replace: true })
        void Promise.all([
          queryClient.invalidateQueries({
            queryKey: qk.admin,
            predicate: (query) => !(query.queryKey[1] === 'page' && query.queryKey[2] === slug),
          }),
          queryClient.invalidateQueries({ queryKey: qk.content }),
        ])
      })
      .catch((err) => setError(errorMessage(err)))
    // mutation identity is stable enough; guarded by startedRef
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate, queryClient])

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    createPage()
  }, [createPage])

  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-md flex-col items-center justify-center gap-4 px-4 py-10 text-center">
      {error ? (
        <>
          <Sticker name="mascot-confused" className="w-36" />
          <h1 className="font-display text-2xl">Couldn&rsquo;t create the page</h1>
          <p className="text-sm text-text-2">{error}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              variant="primary"
              onClick={() => {
                startedRef.current = true
                createPage()
              }}
            >
              <RefreshCw />
              Try again
            </Button>
            <Link to="/admin/pages" className={buttonVariants({ variant: 'default' })}>
              Back to pages
            </Link>
          </div>
        </>
      ) : (
        <>
          <Sticker name="mascot-reading" className="w-40" />
          <h1 className="font-display text-2xl">Starting a blank page…</h1>
          <p className="text-sm text-text-2">Setting up an empty page so you can start writing.</p>
        </>
      )}
    </div>
  )
}
