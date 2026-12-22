import { Button } from '#/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '#/components/ui/dialog'

export interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: React.ReactNode
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  pending?: boolean
  onConfirm: () => void
}

/**
 * Accessible confirmation modal (delete, leave with unsaved changes).
 * Uses the shared Base UI Dialog primitive; caller controls open state.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  pending = false,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" title={title} description={description}>
        <DialogFooter className="border-t-0 bg-transparent max-sm:grid max-sm:grid-cols-2 max-sm:pb-5 [&_button]:max-sm:w-full">
          <Button variant="default" onClick={() => onOpenChange(false)} disabled={pending} autoFocus={danger}>
            {cancelLabel}
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            onClick={onConfirm}
            disabled={pending}
            autoFocus={!danger}
          >
            {pending ? 'Working…' : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default ConfirmDialog
