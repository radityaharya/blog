import { useEffect, useRef, useState } from 'react'
import { Sticker } from '#/components/sticker'
import { cn } from '#/lib/utils'

/**
 * The hero's sticker collage, loker-style: mascot in the middle of a halftone
 * splat, surrounded by die-cut label stickers in a pixel face, checker tape,
 * sparkles. Pointer parallax: each layer drifts by its own depth.
 * Click the mascot → party pose + wiggle.
 */
export function HeroCollage() {
  const ref = useRef<HTMLDivElement>(null)
  const [party, setParty] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect()
        const x = ((e.clientX - r.left) / r.width - 0.5) * 2
        const y = ((e.clientY - r.top) / r.height - 0.5) * 2
        el.style.setProperty('--px', x.toFixed(3))
        el.style.setProperty('--py', y.toFixed(3))
      })
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onMove)
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <div
      ref={ref}
      aria-hidden
      className="relative mx-auto aspect-[5/4] w-full max-w-[34rem] select-none [--px:0] [--py:0]"
    >
      {/* halftone splat */}
      <div
        className="absolute inset-[8%_10%_6%_12%] rounded-[46%_54%_42%_58%/55%_45%_55%_45%] [--pat-ink:var(--pink)] halftone opacity-90"
        style={{ backgroundSize: '9px 9px' }}
      />

      <Layer depth={6} className="top-[4%] right-[6%] w-[38%] rotate-[-14deg]">
        <div className="checker h-6 w-full rounded-sm" />
      </Layer>
      <Layer depth={9} className="bottom-[12%] left-[0%] w-[34%] rotate-[-10deg]">
        <div className="checker h-7 w-full rounded-sm" />
      </Layer>

      <Layer depth={14} className="top-[14%] left-[2%] rotate-[-8deg]">
        <Label className="bg-cyan">Hello!</Label>
      </Layer>
      <Layer depth={18} className="top-[47%] left-[-2%] rotate-[6deg]">
        <Label className="bg-violet">deploy</Label>
      </Layer>
      <Layer depth={12} className="top-[30%] right-[-2%] rotate-[-6deg]">
        <Label className="bg-lime">&lt;/&gt;</Label>
      </Layer>
      <Layer depth={20} className="bottom-[4%] right-[4%] rotate-[-4deg]">
        <Label className="bg-green px-5 text-[clamp(1.4rem,3vw,2.1rem)]">ship it</Label>
      </Layer>

      <Layer depth={22} className="top-[2%] left-[34%] w-[11%] rotate-12">
        <Sticker name="sticker-sparkle" size={64} priority />
      </Layer>
      <Layer depth={10} className="bottom-[18%] left-[30%] w-[9%] -rotate-12">
        <Sticker name="sticker-sparkle" size={48} />
      </Layer>
      <Layer depth={16} className="top-[52%] right-[2%] w-[20%] rotate-6">
        <Sticker name="sticker-cloud" size={120} />
      </Layer>
      <Layer depth={24} className="bottom-[0%] left-[12%] w-[17%] -rotate-6">
        <Sticker name="sticker-coffee" size={100} />
      </Layer>

      {/* dots */}
      <span className="absolute top-[10%] right-[30%] size-3 rounded-full border-[3px] border-ink bg-yellow" />
      <span className="absolute bottom-[30%] right-[34%] size-2.5 rounded-full border-[3px] border-ink bg-pink" />
      <span className="absolute top-[40%] left-[24%] size-2 rounded-full bg-ink" />

      {/* mascot */}
      <button
        type="button"
        tabIndex={-1}
        onClick={() => {
          setParty(true)
          setTimeout(() => setParty(false), 1400)
        }}
        className="absolute top-[14%] left-[27%] w-[48%] cursor-pointer transition-transform duration-200 ease-pop will-change-transform hover:scale-[1.04] active:scale-95"
        style={{
          translate: 'calc(var(--px) * 10px) calc(var(--py) * 8px)',
          rotate: 'calc(var(--px) * 4deg)',
        }}
      >
        <Sticker
          name={party ? 'mascot-party' : 'mascot'}
          size={320}
          priority
          className={cn(party && 'animate-wiggle')}
        />
      </button>
    </div>
  )
}

function Layer({ depth, className, children }: { depth: number; className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn('absolute will-change-transform', className)}
      style={{ translate: `calc(var(--px) * ${-depth}px) calc(var(--py) * ${-depth * 0.7}px)` }}
    >
      {children}
    </div>
  )
}

function Label({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        'diecut inline-block rounded-xl px-3.5 py-1 font-pixel text-[clamp(1.1rem,2.3vw,1.6rem)] leading-tight font-bold tracking-wide text-ink',
        className,
      )}
    >
      {children}
    </span>
  )
}
