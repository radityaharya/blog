import type { ComponentProps } from 'react'
import { ArrowRight } from 'lucide-react'
import { cn } from '#/lib/utils'

/** Page gutters: 20 / 32 / 48px, content stops at 1280. */
export function Container({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('mx-auto w-full max-w-[1280px] px-5 md:px-8 lg:px-12', className)} {...props} />
}

/** Vertical rhythm between page sections: 64px on mobile, 96px on desktop. */
export const sectionGap = 'mt-16 md:mt-24'

/** Every section opens with the same hairline and an optional mono index, so a page reads as one continuous sheet. */
export function SectionHead({ title, eyebrow, id, children }: { title: string; eyebrow?: string; id?: string; children?: React.ReactNode }) {
  return (
    <div className="reveal section-rule mb-7 border-t border-border pt-4">
      {eyebrow ? <p className="mb-3 font-mono text-[13px] text-muted-foreground">{eyebrow}</p> : null}
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 id={id} className="font-display text-[clamp(1.75rem,1.4rem+1.2vw,2.5rem)] leading-[1.05] font-bold tracking-[-0.02em]">
          {title}
        </h2>
        {children}
      </div>
    </div>
  )
}

/** Heading for a block inside a section. */
export function SubHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h3 className="font-display text-xl leading-tight font-bold tracking-[-0.01em]">{title}</h3>
      {children}
    </div>
  )
}

export function Arrow({ className }: { className?: string }) {
  return (
    <ArrowRight
      className={cn('size-4 transition-transform duration-[var(--duration-fast)] group-hover/btn:translate-x-0.5', className)}
      strokeWidth={1.75}
      aria-hidden
    />
  )
}

/** Mono caption used for dates and facts. */
export const monoMeta = 'font-mono text-[13px] text-muted-foreground'

/** Cycles the secondary fills (peach, aqua, lilac) so tags stay stable per name. */
const TAG_TONES = ['bg-peach text-[#16140f]', 'bg-aqua text-[#16140f]', 'bg-lilac text-[#16140f]', 'bg-muted text-muted-foreground']
export function tagTone(name: string) {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return TAG_TONES[h % TAG_TONES.length]!
}

export function TagBadge({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn('inline-flex h-[22px] items-center rounded-xs px-2 text-[11.5px] font-semibold whitespace-nowrap', tagTone(name), className)}>
      {name}
    </span>
  )
}

export function Chip({ className, active, ...props }: ComponentProps<'button'> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'inline-flex h-[30px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors duration-[var(--duration-fast)]',
        active ? 'border-primary bg-primary font-semibold text-primary-foreground' : 'border-input font-medium hover:bg-muted',
        className,
      )}
      {...props}
    />
  )
}

export function StaticChip({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      className={cn('inline-flex h-[30px] items-center rounded-full border border-input px-3 text-[13px] font-medium', className)}
      {...props}
    />
  )
}

export function Monogram({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <img
      src="/brand/mark-lime.svg"
      alt=""
      width={size}
      height={size}
      className={cn('shrink-0 rounded-[7px]', className)}
      style={{ width: size, height: size }}
    />
  )
}
