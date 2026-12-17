import { useQuery } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { tagsQuery } from '#/lib/queries'
import { cn } from '#/lib/utils'

/**
 * Chip input for post tags: type + Enter/comma to add, Backspace removes the
 * last chip, suggestions come from tags already used on the site.
 */
export function TagInput({
  value,
  onChange,
  max = 30,
}: {
  value: string[]
  onChange: (tags: string[]) => void
  max?: number
}) {
  const { data: knownTags = [] } = useQuery(tagsQuery())
  const [input, setInput] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const selectedLower = useMemo(() => new Set(value.map((v) => v.toLowerCase())), [value])

  const suggestions = useMemo(() => {
    const q = input.trim().toLowerCase()
    return knownTags
      .filter((t) => !selectedLower.has(t.name.toLowerCase()))
      .filter((t) => (q ? t.name.toLowerCase().includes(q) : true))
      .slice(0, 7)
  }, [knownTags, selectedLower, input])

  function addTag(raw: string) {
    const names = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (!names.length) return
    const next = [...value]
    for (const name of names) {
      if (next.length >= max) break
      if (!next.some((v) => v.toLowerCase() === name.toLowerCase())) next.push(name)
    }
    onChange(next)
    setInput('')
    setActiveIndex(-1)
  }

  function removeAt(index: number) {
    onChange(value.filter((_, i) => i !== index))
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      if (e.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
        addTag(suggestions[activeIndex].name)
      } else if (input.trim()) {
        addTag(input)
      }
      return
    }
    if (e.key === 'Backspace' && !input && value.length) {
      e.preventDefault()
      removeAt(value.length - 1)
      return
    }
    if (e.key === 'ArrowDown' && suggestions.length) {
      e.preventDefault()
      setOpen(true)
      setActiveIndex((i) => (i + 1) % suggestions.length)
      return
    }
    if (e.key === 'ArrowUp' && suggestions.length) {
      e.preventDefault()
      setOpen(true)
      setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1))
      return
    }
    if (e.key === 'Escape') {
      setOpen(false)
      setActiveIndex(-1)
    }
  }

  const canAdd = input.trim().length > 0 && value.length < max

  return (
    <div className="relative">
      <div
        className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-md border-2 border-line bg-surface p-1.5 shadow-pop-1 focus-within:shadow-pop-2 focus-within:outline-3 focus-within:-outline-offset-2 focus-within:outline-ring"
        onClick={() => inputRef.current?.focus()}
      >
        {value.map((tag, i) => (
          <span
            key={`${tag}-${i}`}
            className="inline-flex items-center gap-1 rounded-full border-2 border-line bg-accent-soft py-0.5 pr-1 pl-2 text-xs font-black text-text"
          >
            {tag}
            <button
              type="button"
              aria-label={`Remove tag ${tag}`}
              onClick={(e) => {
                e.stopPropagation()
                removeAt(i)
              }}
              className="grid size-4 cursor-pointer place-items-center rounded-full hover:bg-accent"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            setOpen(true)
            setActiveIndex(-1)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={handleKeyDown}
          placeholder={value.length ? 'Add another…' : 'Add tags…'}
          aria-label="Add a tag"
          className="h-7 min-w-24 flex-1 bg-transparent px-1 text-sm font-bold text-text outline-none placeholder:font-medium placeholder:text-text-3"
        />
      </div>

      {open && (suggestions.length > 0 || canAdd) ? (
        <div
          role="listbox"
          aria-label="Tag suggestions"
          className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-md border-2 border-line bg-surface p-1 shadow-pop-2"
        >
          {canAdd && activeIndex < 0 ? (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => addTag(input)}
              className="flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm font-bold text-text hover:bg-accent-soft"
            >
              <Plus className="size-3.5 shrink-0" />
              Add “{input.trim()}”
            </button>
          ) : null}
          {suggestions.map((t, i) => (
            <button
              key={t.slug}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => addTag(t.name)}
              className={cn(
                'flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-sm font-bold text-text hover:bg-accent-soft',
                i === activeIndex && 'bg-accent-soft',
              )}
            >
              <span className="truncate">{t.name}</span>
              {t.count != null ? (
                <span className="font-mono text-[10px] font-bold text-text-3">{t.count}</span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export default TagInput
