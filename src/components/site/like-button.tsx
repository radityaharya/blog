import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Heart } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { PostDetail } from '#/lib/types'
import { postQuery } from '#/lib/queries'
import { likePost } from '#/server/fns/posts'
import { cn } from '#/lib/utils'

const MAX_CLAPS = 5

function storageKey(slug: string) {
  return `rh:claps:${slug}`
}

function readClaps(slug: string) {
  try {
    const raw = Number(localStorage.getItem(storageKey(slug)) ?? 0)
    return Number.isFinite(raw) ? Math.min(MAX_CLAPS, Math.max(0, Math.floor(raw))) : 0
  } catch {
    return 0
  }
}

function writeClaps(slug: string, value: number) {
  try {
    localStorage.setItem(storageKey(slug), String(value))
  } catch {
    /* storage might be blocked — claps still count for this page view */
  }
}

/**
 * Clap button. Optimistically increments likes on the cached
 * post, rolls back on error, and remembers up to 5 claps per post per browser.
 */
export function LikeButton({
  slug,
  likes,
  preview = false,
}: {
  slug: string
  likes: number
  preview?: boolean
}) {
  const queryClient = useQueryClient()
  const [claps, setClaps] = useState(0)

  useEffect(() => {
    setClaps(readClaps(slug))
  }, [slug])

  const mutation = useMutation({
    mutationFn: (targetSlug: string) => likePost({ data: { slug: targetSlug } }),
    scope: { id: `like:${slug}` },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: postQuery(slug, preview).queryKey })
      const snapshot = queryClient.getQueryData<PostDetail>(postQuery(slug, preview).queryKey)
      queryClient.setQueryData<PostDetail>(postQuery(slug, preview).queryKey, (old) =>
        old ? { ...old, likes: old.likes + 1 } : old,
      )
      return { snapshot }
    },
    onError: (_error, _slugArg, context) => {
      if (context?.snapshot) {
        queryClient.setQueryData(postQuery(slug, preview).queryKey, context.snapshot)
      }
      // roll back the local clap allowance too
      setClaps((current) => {
        const next = Math.max(0, current - 1)
        writeClaps(slug, next)
        return next
      })
    },
    onSuccess: (data) => {
      queryClient.setQueryData<PostDetail>(postQuery(slug, preview).queryKey, (old) =>
        old ? { ...old, likes: Math.max(old.likes, data.likes) } : old,
      )
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: postQuery(slug, preview).queryKey })
    },
  })

  const onClick = () => {
    if (claps >= MAX_CLAPS) return
    const next = claps + 1
    setClaps(next)
    writeClaps(slug, next)
    mutation.mutate(slug)
  }

  const atLimit = claps >= MAX_CLAPS

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={atLimit ? `Liked this post ${likes} times` : `Clap for this post (${likes} likes so far)`}
      aria-disabled={atLimit}
      title={atLimit ? 'You have clapped 5 times' : 'Clap up to 5 times'}
      className={cn(
        'pressable inline-flex h-9 cursor-pointer items-center gap-2 rounded-md bg-brand px-3.5 text-[13px] font-semibold text-brand-foreground hover:opacity-90',
        atLimit && 'cursor-default opacity-70 hover:opacity-70',
      )}
    >
      <Heart className={cn('size-3.5', claps > 0 && 'fill-current')} aria-hidden />
      <span className="tabular-nums">{likes}</span>
      <span className="flex gap-[3px]" aria-hidden>
        {Array.from({ length: MAX_CLAPS }, (_, i) => (
          <span key={i} className={cn('size-1.5 rounded-full', i < claps ? 'bg-brand-foreground' : 'bg-brand-foreground/25')} />
        ))}
      </span>
    </button>
  )
}

export default LikeButton
