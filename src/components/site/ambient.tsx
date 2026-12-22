import { useEffect, useRef } from 'react'

const REVEAL = '.reveal, .reveal-stagger > *, .reveal-grow, .reveal-cells'

/**
 * One-shot scroll reveals. Content is visible by default (SSR, no JS, print, reduced motion);
 * only elements that start below the fold are armed (`data-rv="wait"`), and they are released by an
 * IntersectionObserver, or all at once when the page bottom is reached, so nothing can stay hidden.
 */
export function RevealController() {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const doc = document.documentElement
    const waiting = new Set<Element>()

    const show = (el: Element) => {
      el.setAttribute('data-rv', 'in')
      waiting.delete(el)
      io.unobserve(el)
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting || e.boundingClientRect.top < 0) show(e.target)
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    // First load: the observer reports where everything is without forcing a layout, which matters because the
    // sections in `.offscreen` have not been laid out yet. Anything on screen was painted by SSR and is left alone.
    const first = new IntersectionObserver((entries) => {
      for (const e of entries) {
        first.unobserve(e.target)
        if (e.target.hasAttribute('data-rv')) continue
        if (e.isIntersecting || e.boundingClientRect.top < 0) e.target.setAttribute('data-rv', 'seen')
        else {
          e.target.setAttribute('data-rv', 'wait')
          waiting.add(e.target)
          io.observe(e.target)
        }
      }
      flushAtBottom()
    })
    const flushAtBottom = () => {
      if (!waiting.size) return
      const atBottom = window.innerHeight + window.scrollY >= doc.scrollHeight - 4
      for (const el of [...waiting]) if (atBottom || !el.isConnected) show(el)
    }

    // Elements mounted later (client navigation) animate in even when they land in view.
    const scan = (scope: Element) => {
      const found = scope.matches(REVEAL) ? [scope, ...scope.querySelectorAll(REVEAL)] : [...scope.querySelectorAll(REVEAL)]
      const fresh = found.filter((el) => !el.hasAttribute('data-rv'))
      // All reads before any write: alternating them forces a layout per element.
      const tops = fresh.map((el) => el.getBoundingClientRect().top)
      const fold = window.innerHeight
      for (const [i, el] of fresh.entries()) {
        if (tops[i]! < fold) {
          el.setAttribute('data-rv', 'wait')
          entering.push(el)
        } else {
          el.setAttribute('data-rv', 'wait')
          waiting.add(el)
          io.observe(el)
        }
      }
    }

    let entering: Element[] = []
    let frame = 0

    for (const el of document.querySelectorAll(REVEAL)) first.observe(el)

    // Scanned synchronously (before paint) so freshly mounted content never flashes in its final state.
    const mo = new MutationObserver((records) => {
      for (const r of records) for (const n of r.addedNodes) if (n instanceof Element && n.isConnected) scan(n)
      if (entering.length && !frame)
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => {
            frame = 0
            const batch = entering
            entering = []
            for (const el of batch) el.setAttribute('data-rv', 'in')
          })
        })
    })
    mo.observe(document.body, { childList: true, subtree: true })
    window.addEventListener('scroll', flushAtBottom, { passive: true })
    window.addEventListener('resize', flushAtBottom)

    return () => {
      mo.disconnect()
      io.disconnect()
      first.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', flushAtBottom)
      window.removeEventListener('resize', flushAtBottom)
      for (const el of [...waiting, ...entering]) el.setAttribute('data-rv', 'in')
    }
  }, [])
  return null
}

const LENS = 200

/**
 * The sheet every page sits on: a fixed dot grid (the hero's dots, shrunk to paper texture) that
 * drifts slightly slower than the content, plus a lens that lights up the grid around a fine pointer.
 * Everything moves with transforms; the lens is inert on touch and under reduced motion.
 */
export function Field() {
  const lens = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)')
    const still = window.matchMedia('(prefers-reduced-motion: reduce)')
    const el = lens.current
    const inn = inner.current
    if (!el || !inn) return

    let x = -1000
    let y = -1000
    let tx = x
    let ty = y
    let frame = 0
    let primed = false

    const paint = () => {
      el.style.transform = `translate3d(${x - LENS}px, ${y - LENS}px, 0)`
      inn.style.transform = `translate3d(${LENS - x}px, ${LENS - y}px, 0)`
    }
    const tick = () => {
      x += (tx - x) * 0.22
      y += (ty - y) * 0.22
      if (Math.abs(tx - x) < 0.3 && Math.abs(ty - y) < 0.3) {
        x = tx
        y = ty
        frame = 0
      } else frame = requestAnimationFrame(tick)
      paint()
    }
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !fine.matches || still.matches) return
      tx = e.clientX
      ty = e.clientY
      if (!primed) {
        primed = true
        x = tx
        y = ty
        paint()
      }
      el.dataset.on = ''
      if (!frame) frame = requestAnimationFrame(tick)
    }
    const leave = () => {
      delete el.dataset.on
      primed = false
    }

    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    window.addEventListener('blur', leave)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
      window.removeEventListener('blur', leave)
    }
  }, [])

  return (
    <div aria-hidden className="field">
      <div className="field-dots" />
      <div ref={lens} className="field-lens">
        <div ref={inner} className="field-lens-inner">
          <div className="field-dots field-dots--lit" />
        </div>
      </div>
    </div>
  )
}
