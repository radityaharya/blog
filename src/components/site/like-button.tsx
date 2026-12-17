import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Heart } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { PostDetail } from '#/lib/types'
import { postQuery } from '#/lib/queries'
import { likePost } from '#/server/fns/posts'
import { cn } from '#/lib/utils'
import { Sticker } from '#/components/sticker'

interface Burst {
  id: number
  dx: number
  dy: number
  rot: number
  delay: number
}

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

function BurstHeart({
  dx,
  dy,
  rot,
  delay,
  onDone,
}: {
  dx: number
  dy: number
  rot: number
  delay: number
  onDone: () => void
}) {
  const [go, setGo] = useState(false)
  useEffect(() => {
    const raf = requestAnimationFrame(() => setGo(true))
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <Heart
      aria-hidden
      className="pointer-events-none absolute top-1/2 left-1/2 size-5 fill-pink stroke-ink stroke-[2.5]"
      style={{
        transform: go
          ? `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${rot}deg) scale(1.25)`
          : 'translate(-50%, -50%) scale(0.35)',
        opacity: go ? 0 : 1,
        transition: `transform 700ms var(--ease-pop) ${delay}ms, opacity 700ms ease-out ${delay}ms`,
      }}
      onTransitionEnd={onDone}
    />
  )
}

/**
 * Big sticker-heart clap button. Optimistically increments likes on the cached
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
  const [popKey, setPopKey] = useState(0)
  const [bursts, setBursts] = useState<Burst[]>([])
  const burstId = useRef(0)
  const timers = useRef<number[]>([])

  useEffect(() => {
    setClaps(readClaps(slug))
  }, [slug])

  useEffect(
    () => () => {
      for (const t of timers.current) window.clearTimeout(t)
    },
    [],
  )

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

  const spawnBurst = () => {
    const id = burstId.current++
    const items: Burst[] = Array.from({ length: 5 }, (_, i) => ({
      id: id * 10 + i,
      dx: (Math.random() - 0.5) * 130,
      dy: -(55 + Math.random() * 70),
      rot: (Math.random() - 0.5) * 50,
      delay: i * 35,
    }))
    setBursts((current) => [...current, ...items])
    const timer = window.setTimeout(() => {
      setBursts((current) => current.filter((b) => !items.some((item) => item.id === b.id)))
    }, 1000)
    timers.current.push(timer)
  }

  const onClick = () => {
    if (claps >= MAX_CLAPS) return
    const next = claps + 1
    setClaps(next)
    writeClaps(slug, next)
    setPopKey((k) => k + 1)
    spawnBurst()
    mutation.mutate(slug)
  }

  const atLimit = claps >= MAX_CLAPS

  return (
    <div className="relative inline-flex">
      <button
        type="button"
        onClick={onClick}
        aria-label={atLimit ? `Liked this post ${likes} times` : `Clap for this post (${likes} likes so far)`}
        aria-disabled={atLimit}
        title={atLimit ? 'You have clapped 5 times — thanks!' : 'Clap up to 5 times'}
        className={cn(
          'tile pressable group relative inline-flex cursor-pointer items-center gap-4 rounded-[18px] bg-yellow px-5 py-3.5 text-ink sm:px-6',
          atLimit && 'cursor-default opacity-95',
        )}
      >
        <span key={popKey} className={cn('block w-14 shrink-0 sm:w-16', popKey > 0 && 'animate-wiggle')}>
          <Sticker name="sticker-heart" size={96} alt="" />
        </span>
        <span className="flex flex-col items-start text-left">
          <span className="font-display text-4xl leading-none font-normal sm:text-5xl">{likes}</span>
          <span className="mt-1.5 font-mono text-[11px] leading-tight font-bold">
            {atLimit ? 'all clapped out' : `${MAX_CLAPS - claps} ${MAX_CLAPS - claps === 1 ? 'clap' : 'claps'} left`}
          </span>
          <span className="mt-1 flex gap-1" aria-hidden>
            {Array.from({ length: MAX_CLAPS }, (_, i) => (
              <span
                key={i}
                className={cn(
                  'size-2 rounded-full border-2 border-ink',
                  i < claps ? 'bg-pink' : 'bg-paper',
                )}
              />
            ))}
          </span>
        </span>
        {bursts.map((burst) => (
          <BurstHeart
            key={burst.id}
            dx={burst.dx}
            dy={burst.dy}
            rot={burst.rot}
            delay={burst.delay}
            onDone={() => setBursts((current) => current.filter((b) => b.id !== burst.id))}
          />
        ))}
      </button>
    </div>
  )
}

export default LikeButton
