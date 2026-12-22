import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// Twice round, so a digit can roll past 9 without running backwards.
const STRIP = Array.from({ length: 20 }, (_, i) => i % 10).join('\n')
const at = (row: number) => `translateY(${-row * 5}%)`
const TICK = 1000
const DAY = 86_400_000

function Digit({ value }: { value: number }) {
  const strip = useRef<HTMLSpanElement>(null)
  const prev = useRef(value)
  useLayoutEffect(() => {
    const from = prev.current
    if (from === value) return
    prev.current = value
    const roll = strip.current?.animate([{ transform: at(from) }, { transform: at(value > from ? value : value + 10) }], {
      duration: 800,
      easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    })
    return () => roll?.cancel()
  }, [value])
  return (
    <span className="block h-[1.2em] overflow-hidden [mask-image:linear-gradient(transparent,#000_18%,#000_82%,transparent)]">
      <span ref={strip} className="block whitespace-pre" style={{ transform: at(value) }}>
        {STRIP}
      </span>
    </span>
  )
}

/** Starts at a real count and climbs at `perDay`, one roll a second. Holds still off screen and with reduced motion. */
export function RollingNumber({ value, since, perDay }: { value: number; since: number; perDay: number }) {
  const box = useRef<HTMLSpanElement>(null)
  const [shown, setShown] = useState(value)

  useEffect(() => {
    setShown(value)
    if (perDay <= 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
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

  const chars = [...shown.toLocaleString('en')]
  return (
    <span ref={box}>
      <span className="sr-only">{value.toLocaleString('en')}</span>
      <span aria-hidden className="flex leading-[1.2] tabular-nums select-none">
        {/* Keyed from the right, so each place keeps its column when the number gets longer. */}
        {chars.map((c, i) => (c === ',' ? <span key={chars.length - i}>,</span> : <Digit key={chars.length - i} value={Number(c)} />))}
      </span>
    </span>
  )
}
