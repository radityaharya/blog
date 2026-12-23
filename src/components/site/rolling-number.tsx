import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { cn } from '#/lib/utils'

// Twice round, so a digit can roll past 9 without running backwards.
const STRIP = Array.from({ length: 20 }, (_, i) => i % 10).join('\n')
const at = (row: number) => `translateY(${-row * 5}%)`
const TICK = 1000
const DAY = 86_400_000
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function Digit({ value, from: start, className }: { value: number; from: number; className?: string }) {
  const strip = useRef<HTMLSpanElement>(null)
  const prev = useRef(start)
  useLayoutEffect(() => {
    const from = prev.current
    if (from === value) return
    prev.current = value
    if (still()) return
    const roll = strip.current?.animate([{ transform: at(from) }, { transform: at(value > from ? value : value + 10) }], {
      duration: 800,
      easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    })
    return () => roll?.cancel()
  }, [value])
  return (
    <span className={cn('block h-[1lh] overflow-hidden', className)}>
      <span ref={strip} className="block whitespace-pre" style={{ transform: at(value) }}>
        {STRIP}
      </span>
    </span>
  )
}

/** Rolls each digit to its new value whenever `text` changes. The first render stands still. */
export function RollingText({ text, label = text, digitClassName }: { text: string; label?: string; digitClassName?: string }) {
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
  }, [])
  const chars = [...text]
  return (
    <>
      <span className="sr-only">{label}</span>
      {/* Whole-pixel rows: a fraction would leave settled digits slightly off the letters beside them. */}
      <span aria-hidden className="inline-flex leading-[round(1.2em,1px)] tabular-nums select-none">
        {/* Keyed from the right, so each place keeps its column when the number gets longer. */}
        {chars.map((c, i) => {
          const place = chars.length - i
          if (c < '0' || c > '9') return <span key={`${place}-mark`}>{c}</span>
          return <Digit key={place} value={Number(c)} from={mounted.current ? 0 : Number(c)} className={digitClassName} />
        })}
      </span>
    </>
  )
}

/** Starts at a real count and climbs at `perDay`, one roll a second. Holds still off screen and with reduced motion. */
export function RollingNumber({ value, since, perDay }: { value: number; since: number; perDay: number }) {
  const box = useRef<HTMLSpanElement>(null)
  const [shown, setShown] = useState(value)

  useEffect(() => {
    setShown(value)
    if (perDay <= 0 || still()) return
    let timer: ReturnType<typeof setInterval> | undefined
    // At most a day ahead of the last real count.
    const tick = () => setShown(Math.round(value + perDay * Math.min(1, Math.max(0, (Date.now() - since) / DAY))))
    const seen = new IntersectionObserver(([entry]) => {
      clearInterval(timer)
      if (entry?.isIntersecting) timer = setInterval(tick, TICK)
    })
    if (box.current) seen.observe(box.current)
    return () => {
      seen.disconnect()
      clearInterval(timer)
    }
  }, [value, since, perDay])

  return (
    <span ref={box}>
      <RollingText
        text={shown.toLocaleString('en')}
        label={value.toLocaleString('en')}
        digitClassName="[mask-image:linear-gradient(transparent,#000_18%,#000_82%,transparent)]"
      />
    </span>
  )
}
