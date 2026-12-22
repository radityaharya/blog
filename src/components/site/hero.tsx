import type { CSSProperties, ReactNode } from 'react'
import { cn } from '#/lib/utils'

type Shape = { x: number; y: number; w?: number; ring?: boolean }

// One dot is 72 across and dots sit 48 apart: the same grid, once as a square and once as a single row.
const SQUARE: Shape[] = [
  { x: 0, y: 0 }, { x: 120, y: 0 }, { x: 240, y: 0 },
  { x: 0, y: 120 }, { x: 120, y: 120, w: 192 },
  { x: 0, y: 240 }, { x: 120, y: 240 }, { x: 240, y: 240, ring: true },
]
const ROW: Shape[] = [{ x: 0, y: 0 }, { x: 108, y: 0 }, { x: 216, y: 0, w: 180 }, { x: 432, y: 0, ring: true }]

/** The hero's one decoration: separate dots, two of them joined into a pill, the last still an outline. */
function Dots({ shapes, viewBox, className }: { shapes: Shape[]; viewBox: string; className?: string }) {
  return (
    <svg aria-hidden viewBox={viewBox} className={cn('overflow-visible', className)}>
      {shapes.map(({ x, y, w = 72, ring }, i) =>
        ring ? (
          <circle key={i} className="dot-ring" cx={x + 36} cy={y + 36} r="33" pathLength={100} fill="transparent" stroke="#16140F" strokeWidth="6" />
        ) : (
          <rect key={i} className={cn('dot', w > 72 && 'dot-pill')} x={x} y={y} width={w} height="72" rx="36" fill="#16140F" style={{ '--i': i } as CSSProperties} />
        ),
      )}
    </svg>
  )
}

/**
 * The one lime panel on the site. The headline has the full width to itself; the dots answer from the
 * bottom right corner, level with the first line of body and the buttons. On a phone they line up as a single row along the foot of the panel.
 */
export function Hero({
  badge,
  title,
  body,
  children,
}: {
  badge?: string
  title: string
  body?: string
  children?: ReactNode
}) {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-brand px-5 py-6 text-brand-foreground sm:p-10 lg:p-16">
      <div className="hero-seq">
        {badge ? (
          <span className="inline-flex h-7 items-center rounded-xs bg-[#16140F] px-2.5 text-[13px] font-semibold text-[#F5F3EE]">{badge}</span>
        ) : null}
        <h1 className="type-hero mt-7 lg:mt-8">{title}</h1>
        <div className="mt-5 flex flex-col gap-10 sm:mt-8 sm:flex-row sm:justify-between lg:mt-14">
          <div className="flex min-w-0 flex-col justify-between gap-8">
            {body ? <p className="type-lead max-w-[33rem] sm:-mt-1.5 text-[#2e3a10]">{body}</p> : null}
            {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
          </div>
          <Dots shapes={ROW} viewBox="0 0 504 72" className="w-full sm:hidden" />
          <Dots shapes={SQUARE} viewBox="0 0 312 312" className="dots hidden w-36 shrink-0 self-end sm:block md:w-44 lg:w-60" />
        </div>
      </div>
    </section>
  )
}
