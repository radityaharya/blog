import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '#/lib/utils'

const widths = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
} as const

export function Dialog({
  ...props
}: ComponentProps<typeof BaseDialog.Root>) {
  return <BaseDialog.Root {...props} />
}

export function DialogTrigger({ className, ...props }: ComponentProps<typeof BaseDialog.Trigger>) {
  return <BaseDialog.Trigger className={cn('cursor-pointer', className)} {...props} />
}

export function DialogClose({ className, ...props }: ComponentProps<typeof BaseDialog.Close>) {
  return <BaseDialog.Close className={cn('cursor-pointer', className)} {...props} />
}

export interface DialogContentProps {
  children: ReactNode
  className?: string
  size?: keyof typeof widths
  /** Edge-anchored sheet instead of a centered dialog. */
  side?: 'center' | 'right' | 'left'
  showClose?: boolean
  title?: ReactNode
  description?: ReactNode
  /** Accessible label when no visible title is rendered. */
  ariaLabel?: string
}

/**
 * Centered modal panel or edge sheet, drawn as a hard-shadow sticker panel.
 */
export function DialogContent({
  children,
  className,
  size = 'md',
  side = 'center',
  showClose = true,
  title,
  description,
  ariaLabel,
}: DialogContentProps) {
  return (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop className="fixed inset-0 z-[70] bg-ink/50 transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 dark:bg-black/70" />
      <BaseDialog.Popup
        aria-label={ariaLabel}
        className={cn(
          'fixed z-[75] flex flex-col border-line bg-surface text-text outline-hidden transition-[opacity,translate,scale] duration-150',
          side === 'center' &&
            cn(
              'top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-lg border-2 shadow-pop-3 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0',
              widths[size],
            ),
          side === 'right' &&
            'top-0 right-0 h-dvh w-full max-w-[min(600px,100vw)] border-l-2 [box-shadow:-6px_0_0_var(--shadow)] data-[ending-style]:translate-x-full data-[starting-style]:translate-x-full',
          side === 'left' &&
            'top-0 left-0 h-dvh w-full max-w-[min(300px,88vw)] border-r-2 [box-shadow:6px_0_0_var(--shadow)] data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full',
          className,
        )}
      >
        {(title || showClose) && (
          <div className="flex items-start gap-3 border-b-2 border-line bg-surface-2 px-4 py-3 sm:px-5">
            <div className="min-w-0 flex-1">
              {title ? (
                <BaseDialog.Title className="font-black text-lg leading-tight text-text">{title}</BaseDialog.Title>
              ) : null}
              {description ? (
                <BaseDialog.Description className="mt-1 text-sm text-text-2">
                  {description}
                </BaseDialog.Description>
              ) : null}
            </div>
            {showClose ? (
              <BaseDialog.Close
                aria-label="Close"
                className="pressable -mt-0.5 grid size-8 shrink-0 cursor-pointer place-items-center rounded-md border-2 border-line bg-surface text-text shadow-pop-1 hover:bg-yellow"
              >
                <X className="size-4" />
              </BaseDialog.Close>
            ) : null}
          </div>
        )}
        {children}
      </BaseDialog.Popup>
    </BaseDialog.Portal>
  )
}

export function DialogFooter({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-end gap-2 border-t-2 border-line bg-surface-2 px-4 py-3 sm:px-5',
        className,
      )}
    >
      {children}
    </div>
  )
}

export default Dialog
