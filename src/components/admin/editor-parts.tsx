import { useEffect, type ComponentProps, type ReactNode, type RefObject } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'
import { hintClass, SaveStatus, type SaveState } from './kit'

/** Pinned bar over the post and page editors: what state the document is in, and the buttons that change it. */
export function EditorBar({ status, state, saved, children }: { status: ReactNode; state: SaveState; saved: ReactNode; children: ReactNode }) {
  return (
    <div className="sticky top-0 z-20 -mx-4 -mt-6 flex h-15 items-center justify-between gap-3 border-b border-border bg-background px-4 sm:-mx-6 sm:-mt-8 sm:px-6 md:top-14">
      <div className="flex min-w-0 items-center gap-x-4 max-sm:flex-col max-sm:items-start">
        {status}
        <SaveStatus state={state} saved={saved} className="max-w-full max-sm:text-xs" />
      </div>
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {/* Below xl the settings sit under the text, which can be many screens long. */}
        <Button variant="ghost" size="icon" className="xl:hidden" aria-label="Go to settings" title="Settings" onClick={() => document.getElementById('editor-settings')?.scrollIntoView({ behavior: 'smooth' })}>
          <SlidersHorizontal />
        </Button>
        {children}
      </div>
    </div>
  )
}

/** The title, set like a headline. It wraps and grows instead of scrolling sideways. */
export function TitleField({ id, label, value, onChange, error, inputRef }: { id: string; label: string; value: string; onChange: (v: string) => void; error: boolean; inputRef: RefObject<HTMLTextAreaElement | null> }) {
  // Browsers without field-sizing need the height set by hand.
  useEffect(() => {
    const el = inputRef.current
    if (!el || CSS.supports('field-sizing', 'content')) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value, inputRef])
  return (
    <div className="pt-6 pb-5 sm:pt-8">
      <h1 className="sr-only">{value.trim() || label}</h1>
      <textarea
        ref={inputRef}
        id={id}
        rows={1}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.preventDefault()
        }}
        placeholder={label}
        aria-label={label}
        aria-invalid={error || undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="type-title -mx-2 -my-1 block field-sizing-content w-[calc(100%+1rem)] resize-none overflow-hidden rounded-lg bg-transparent px-2 py-1 touch:min-h-11 text-[clamp(1.75rem,1.4rem+1.4vw,2.5rem)] text-foreground outline-hidden transition-colors placeholder:text-muted-foreground hover:bg-muted/50 focus:bg-card"
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-xs font-medium text-destructive-text">
          Add a title to save this.
        </p>
      ) : null}
    </div>
  )
}

/** A text input with a fixed part before or after it, like /blog/ or .radityaharya.com. */
export function AffixInput({ prefix, suffix, className, ...props }: { prefix?: string; suffix?: string } & Omit<ComponentProps<'input'>, 'prefix'>) {
  const affix = 'flex shrink-0 items-center text-sm text-muted-foreground'
  return (
    <div className="flex h-10 min-w-0 overflow-hidden rounded-lg border border-input bg-card focus-within:border-ring focus-within:shadow-[0_0_0_3px_rgba(201,242,93,0.55)] touch:h-11">
      {prefix ? <span className={cn(affix, 'pl-3')}>{prefix}</span> : null}
      <input
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        className={cn('min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground touch:text-base', prefix ? 'pl-0.5' : 'pl-3', suffix ? 'pr-0.5' : 'pr-3', className)}
        {...props}
      />
      {suffix ? <span className={cn(affix, 'pr-3')}>{suffix}</span> : null}
    </div>
  )
}

/** Roughly how the page looks in a search result. */
export function SearchPreview({ path, title, description }: { path: string; title: string; description: string }) {
  return (
    <div>
      <p className={hintClass}>Preview</p>
      <div className="mt-1.5 rounded-lg bg-muted p-3">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <img src="/favicon-32.png" alt="" width={16} height={16} className="size-4 shrink-0 rounded-full" />
          <span className="truncate text-muted-foreground">{path}</span>
        </div>
        <p className="mt-1.5 line-clamp-2 text-[15px] leading-snug font-semibold text-brand-text">{title}</p>
        <p className="mt-1 line-clamp-3 text-[13px] leading-relaxed text-muted-foreground">{description}</p>
      </div>
    </div>
  )
}
