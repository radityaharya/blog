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
 * Centered modal panel or edge sheet, with a quiet border and the floating shadow.
 * On phones a titled dialog fills the screen, and a small one (confirmations) rises from the bottom edge.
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
      <BaseDialog.Backdrop forceRender className="fixed inset-0 z-[75] bg-[#16140f]/50 transition-opacity duration-[180ms] data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 dark:bg-black/70" />
      <BaseDialog.Popup
        aria-label={ariaLabel}
        className={cn( 'fixed z-[75] flex flex-col border-border bg-card text-foreground outline-hidden transition-[opacity,translate,scale] duration-[180ms]',
          side === 'center' &&
            cn( 'top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border shadow-[var(--shadow-float)] data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0',
              widths[size],
              title && 'max-sm:inset-x-0 max-sm:w-full max-sm:translate-x-0 max-sm:translate-y-0 max-sm:border-x-0 max-sm:border-b-0 max-sm:data-[ending-style]:translate-y-6 max-sm:data-[starting-style]:translate-y-6',
              title && size === 'sm' && 'max-sm:top-auto max-sm:bottom-0 max-sm:rounded-b-none max-sm:pb-[env(safe-area-inset-bottom)]',
              title && size !== 'sm' && 'max-sm:top-0 max-sm:h-dvh max-sm:max-h-none max-sm:rounded-none max-sm:border-t-0',
            ),
          side === 'right' && 'top-0 right-0 h-dvh w-full max-w-[min(600px,100vw)] border-l shadow-[var(--shadow-float)] data-[ending-style]:translate-x-full data-[starting-style]:translate-x-full',
          side === 'left' && 'top-0 left-0 h-dvh w-full max-w-[min(300px,88vw)] border-r shadow-[var(--shadow-float)] data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full',
          className,
        )}
      >
        {(title || showClose) && (
          <div className="flex items-start gap-3 border-b border-border px-5 py-4">
            <div className="min-w-0 flex-1">
              {title ? (
                <BaseDialog.Title className="font-display text-lg font-semibold leading-tight tracking-tight text-foreground">{title}</BaseDialog.Title>
              ) : null}
              {description ? (
                <BaseDialog.Description className="mt-1 text-sm text-muted-foreground">
                  {description}
                </BaseDialog.Description>
              ) : null}
            </div>
            {showClose ? (
              <BaseDialog.Close
                aria-label="Close"
                className="pressable -mt-0.5 grid size-8 touch:-my-2 touch:-mr-2 touch:size-11 shrink-0 cursor-pointer place-items-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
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

/** Put this on a form inside a dialog: the body scrolls and the footer stays in view. */
export const dialogFormClass = 'flex min-h-0 flex-1 flex-col'

export function DialogBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5', className)}>{children}</div>
}

export function DialogFooter({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn( 'flex flex-wrap items-center justify-end gap-2 border-t border-border bg-panel px-5 py-3',
        className,
      )}
    >
      {children}
    </div>
  )
}

export default Dialog
