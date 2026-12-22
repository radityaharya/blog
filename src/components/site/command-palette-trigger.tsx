import { Search } from 'lucide-react'
import { Suspense, lazy, useEffect, useState } from 'react'
import { cn } from '#/lib/utils'

const OPEN_EVENT = 'rh:open-command-palette'
const load = () => import('./command-palette')
const Palette = lazy(load)

/** Compact header button that opens the palette; hidden on narrow screens. */
export function CommandPaletteTrigger({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}
      onPointerEnter={() => void load()}
      onFocus={() => void load()}
      aria-label="Open command palette"
      aria-keyshortcuts="Meta+K Control+K"
      title="Command palette (⌘K)"
      className={cn(
        'pressable hidden h-9 shrink-0 cursor-pointer items-center gap-2 rounded-sm px-2.5 text-[12.5px] font-medium text-muted-foreground shadow-[inset_0_0_0_1px_var(--input)] hover:bg-muted hover:text-foreground active:scale-[0.97] md:inline-flex',
        className,
      )}
    >
      <Search className="size-3.5" aria-hidden />
      <span className="hidden lg:inline">Search</span>
      <kbd className="inline-flex h-5 items-center rounded-xs bg-muted px-1.5 font-mono text-[11px] leading-none font-medium text-muted-foreground">
        ⌘K
      </kbd>
    </button>
  )
}

/** Listens for ⌘K and the header button. The palette itself is only downloaded once someone reaches for it. */
export function CommandPaletteHost() {
  const [open, setOpen] = useState(false)
  const [used, setUsed] = useState(false)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.shiftKey || event.repeat) return
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      setUsed(true)
      setOpen((value) => !value)
    }
    const onOpen = () => {
      setUsed(true)
      setOpen(true)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener(OPEN_EVENT, onOpen)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener(OPEN_EVENT, onOpen)
    }
  }, [])

  return used ? (
    <Suspense fallback={null}>
      <Palette open={open} onOpenChange={setOpen} />
    </Suspense>
  ) : null
}
