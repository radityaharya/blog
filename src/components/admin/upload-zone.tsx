import { Upload } from 'lucide-react'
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
          'flex w-full cursor-pointer items-center justify-center gap-3 rounded-2xl border border-dashed border-input px-4 py-5 text-left transition-colors hover:bg-card',
          dragging && 'border-solid border-foreground bg-card',
          disabled && 'cursor-not-allowed opacity-60',
        )}
      >
        <Upload className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold">
            {dragging ? (
              'Drop to upload'
            ) : (
              <>
                <span className="touch:hidden">Drop files here, paste, or browse</span>
                <span className="hidden touch:inline">Choose files to upload</span>
              </>
            )}
          </span>
          <span className="block text-[13px] text-muted-foreground">Images and other files, up to 25 MB each</span>
        </span>
      </button>
    </div>
  )
}

export default UploadZone
