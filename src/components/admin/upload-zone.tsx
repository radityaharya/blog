import { ImagePlus, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cn } from '#/lib/utils'

/**
 * Multi-file drop zone for the media library: drag & drop, click to browse,
 * or paste files from the clipboard while this component is mounted.
 */
export function UploadZone({
  onFiles,
  disabled = false,
  className,
}: {
  onFiles: (files: File[]) => void
  disabled?: boolean
  className?: string
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const dragDepth = useRef(0)
  const onFilesRef = useRef(onFiles)
  onFilesRef.current = onFiles
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    if (disabled) return
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return
      }
      const files = e.clipboardData?.files
      if (!files || files.length === 0) return
      e.preventDefault()
      onFilesRef.current(Array.from(files))
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [disabled])

  function handleDragEnter(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault()
    if (disabled) return
    if (!e.dataTransfer.types.includes('Files')) return
    dragDepth.current += 1
    setDragging(true)
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    if (disabled) return
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  }

  function handleDragLeave(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault()
    if (disabled) return
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDragging(false)
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault()
    if (disabled) return
    dragDepth.current = 0
    setDragging(false)
    const files = Array.from(e.dataTransfer.files)
    if (files.length) onFiles(files)
  }

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn('relative', className)}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : []
          e.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        aria-label="Upload files. Click to browse, drop files here, or paste from clipboard."
        className={cn(
          'pressable flex w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-[3px] border-dashed border-line bg-surface px-4 py-6 text-center text-text shadow-pop-2 sm:flex-row sm:gap-4 sm:py-5 sm:text-left',
          dragging && '-translate-x-0.5 -translate-y-0.5 border-solid bg-accent-soft shadow-pop-3',
          disabled && 'cursor-not-allowed opacity-60',
        )}
      >
        <span
          className={cn(
            'tile-sm grid size-11 shrink-0 place-items-center rounded-lg bg-accent transition-transform duration-150 ease-pop',
            dragging && '-rotate-6 scale-105',
          )}
          aria-hidden="true"
        >
          {dragging ? <Upload className="size-5" /> : <ImagePlus className="size-5" />}
        </span>
        <span className="min-w-0">
          <span className="block text-sm leading-snug font-black sm:text-base">
            {dragging ? 'Drop to upload' : 'Drop files here, click to browse, or paste'}
          </span>
          <span className="mt-1 block text-xs font-bold text-text-2">
            Images and other files up to 25 MB ·{' '}
            <kbd className="rounded-sm border-2 border-line bg-surface-2 px-1 font-mono text-[10px]">⌘V</kbd>{' '}
            pastes from clipboard
          </span>
        </span>
      </button>
    </div>
  )
}

export default UploadZone
