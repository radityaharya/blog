import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// Twice round, so a digit can roll past 9 without running backwards.
const STRIP = Array.from({ length: 20 }, (_, i) => i % 10).join('\n')
const at = (row: number) => `translateY(${-row * 5}%)`
const TICK = 1000
const DAY = 86_400_000
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function Digit({ value, from: start }: { value: number; from: number }) {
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
    <span className="block h-[1lh] overflow-hidden [mask-image:linear-gradient(transparent,#000_18%,#000_82%,transparent)]">
      <span ref={strip} className="block whitespace-pre" style={{ transform: at(value) }}>
        {STRIP}
      </span>
    </span>
  )
}

/** Fades to its new text whenever it changes. The first render stands still. */
export function SoftText({ children: text }: { children: string }) {
  const el = useRef<HTMLSpanElement>(null)
  const prev = useRef(text)
  useLayoutEffect(() => {
    if (prev.current === text) return
    prev.current = text
    if (still()) return
    const fade = el.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' })
    return () => fade?.cancel()
  }, [text])
  return <span ref={el}>{text}</span>
}

/** Starts at a real count and climbs at `perDay`, one roll a second. Holds still off screen and with reduced motion. */
export function RollingNumber({ value, since, perDay }: { value: number; since: number; perDay: number }) {
  const box = useRef<HTMLSpanElement>(null)
  const [shown, setShown] = useState(value)
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    if (perDay <= 0 || still()) return setShown(value)
    let timer: ReturnType<typeof setInterval> | undefined
    // At most a day ahead of the last real count.
    const tick = () => setShown(Math.round(value + perDay * Math.min(1, Math.max(0, (Date.now() - since) / DAY))))
    // Straight to the current estimate, so a new value takes one roll and not two.
    tick()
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

  const chars = [...shown.toLocaleString('en')]
  return (
    <span ref={box}>
      <span className="sr-only">{value.toLocaleString('en')}</span>
      {/* Whole-pixel rows: a fraction would leave settled digits slightly off the commas beside them. */}
      <span aria-hidden className="inline-flex leading-[round(1.2em,1px)] tabular-nums select-none">
        {/* Keyed from the right, so each place keeps its column when the number gets longer. */}
        {chars.map((c, i) => {
          const place = chars.length - i
          return c === ',' ? <span key={place}>,</span> : <Digit key={place} value={Number(c)} from={mounted.current ? 0 : Number(c)} />
        })}
      </span>
    </span>
  )
}
