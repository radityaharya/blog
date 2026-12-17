import { useEffect, useRef, useState } from 'react'
import { useRouterState } from '@tanstack/react-router'

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * Thin tangerine loading bar pinned to the top of the viewport. Tracks router
 * pending/loading state and fakes creeping progress, snapping to 100% and
 * fading out as soon as the navigation settles. No-op under reduced motion.
 */
export function NavProgress() {
  const active = useRouterState({ select: (state) => state.isLoading || state.status === 'pending' })
  const [progress, setProgress] = useState(0)
  const [visible, setVisible] = useState(false)
  const wasActive = useRef(false)

  useEffect(() => {
    const reduced = prefersReducedMotion()
    let interval: number | undefined
    let hideTimer: number | undefined
    let resetTimer: number | undefined

    if (active) {
      wasActive.current = true
      setVisible(true)
      setProgress((value) => (value >= 100 || value === 0 ? 8 : value))
      if (!reduced) {
        // Ease toward 92% and slow down, the classic fake-progress crawl.
        interval = window.setInterval(() => {
          setProgress((value) => {
            if (value >= 92) return value
            return Math.min(92, value + Math.max(0.4, (92 - value) * 0.07))
          })
        }, 160)
      } else {
        setProgress(100)
      }
    } else if (wasActive.current) {
      wasActive.current = false
      setProgress(100)
      hideTimer = window.setTimeout(() => setVisible(false), reduced ? 0 : 180)
      resetTimer = window.setTimeout(() => setProgress(0), reduced ? 0 : 420)
    }

    return () => {
      if (interval !== undefined) window.clearInterval(interval)
      if (hideTimer !== undefined) window.clearTimeout(hideTimer)
      if (resetTimer !== undefined) window.clearTimeout(resetTimer)
    }
  }, [active])

  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px]">
      <div
        className="h-full bg-accent shadow-[0_1px_0_var(--ink)] transition-[width,opacity] duration-200 ease-out"
        style={{ width: `${progress}%`, opacity: visible ? 1 : 0 }}
      />
    </div>
  )
}

export default NavProgress
