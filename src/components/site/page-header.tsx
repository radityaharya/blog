import type { ReactNode } from 'react'
import { Sticker, type StickerName } from '#/components/sticker'
import { cn } from '#/lib/utils'

type StickerTone = 'pink' | 'accent' | 'yellow' | 'cyan' | 'lime' | 'violet'

const TONE_VAR: Record<StickerTone, string | undefined> = {
  accent: undefined,
  pink: 'var(--pink)',
  yellow: 'var(--yellow)',
  cyan: 'var(--cyan)',
  lime: 'var(--lime)',
  violet: 'var(--violet)',
}

/** A tilted die-cut word for big display headlines. */
export function StickerWord({
  children,
  tone = 'pink',
  wrap = false,
  className,
}: {
  children: ReactNode
  tone?: StickerTone
  wrap?: boolean
  className?: string
}) {
  const bg = TONE_VAR[tone]
  return (
    <em
      className={cn('sticker mx-[0.08em] max-w-full not-italic', wrap && 'break-words', className)}
      style={{ ...(bg ? { background: bg } : {}), ...(wrap ? { whiteSpace: 'normal' } : {}) }}
    >
      {children}
    </em>
  )
}

/**
 * Renders a headline string with one word lifted into a tilted sticker.
 * Matches `word` (case/punctuation-insensitive), falling back to the last word.
 */
export function StickerTitle({
  text,
  word,
  tone = 'pink',
  className,
}: {
  text: string
  word?: string
  tone?: StickerTone
  className?: string
}) {
  const words = text.trim().split(/\s+/)
  const clean = (w: string) => w.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()
  let index = word ? words.findIndex((w) => clean(w) === clean(word)) : -1
  if (index < 0) index = words.length - 1
  return (
    <span className={className}>
      {words.map((w, i) => (
        <span key={i}>
          {i === index ? <StickerWord tone={tone}>{w}</StickerWord> : w}
          {i < words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </span>
  )
}

/** Standard page hero: big display title, bold lede, and a mascot sticker. */
export function PageHeader({
  title,
  description,
  sticker,
  children,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  sticker: StickerName
  children?: ReactNode
  className?: string
}) {
  return (
    <header className={cn('relative mt-8 mb-12 sm:mb-16', className)}>
      <div className="flex flex-col-reverse gap-4 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-8">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(2.3rem,1.05rem+5vw,4.2rem)] leading-[1.02] font-normal tracking-[-0.025em] text-balance">
            {title}
          </h1>
          {description ? (
            <p className="mt-5 max-w-[38rem] text-[1.0625rem] leading-relaxed font-bold text-text-2">{description}</p>
          ) : null}
          {children}
        </div>
        <Sticker
          name={sticker}
          size={220}
          priority
          aria-hidden
          className="w-24 shrink-0 rotate-[5deg] self-end sm:w-36 lg:w-44 sm:self-start"
        />
      </div>
    </header>
  )
}
