import { Select as BaseSelect } from '@base-ui/react/select'
import { Check, ChevronsUpDown } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '#/lib/utils'

export function SelectRoot<Value, Multiple extends boolean | undefined = false>(
  props: ComponentProps<typeof BaseSelect.Root<Value, Multiple>>,
) {
  return <BaseSelect.Root<Value, Multiple> {...props} />
}

export function SelectTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof BaseSelect.Trigger>) {
  return (
    <BaseSelect.Trigger
      className={cn(
        'pressable flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-md border-2 border-line bg-surface px-3 text-left text-sm font-bold text-text shadow-pop-1 hover:bg-surface-2 data-[popup-open]:bg-accent-soft',
        className,
      )}
      {...props}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <BaseSelect.Icon className="shrink-0 text-text-2">
        <ChevronsUpDown className="size-4" />
      </BaseSelect.Icon>
    </BaseSelect.Trigger>
  )
}

export function SelectValue({
  className,
  placeholder,
  children,
}: {
  className?: string
  placeholder?: ReactNode
  children?: ReactNode | ((value: unknown) => ReactNode)
}) {
  return (
    <BaseSelect.Value className={cn('block truncate', className)} placeholder={placeholder}>
      {children as ComponentProps<typeof BaseSelect.Value>['children']}
    </BaseSelect.Value>
  )
}

export function SelectContent({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <BaseSelect.Portal>
      <BaseSelect.Positioner sideOffset={6} alignItemWithTrigger={false} className="z-[95] outline-hidden">
        <BaseSelect.Popup
          className={cn(
            'max-h-72 min-w-[var(--anchor-width)] origin-[var(--transform-origin)] overflow-y-auto rounded-md border-2 border-line bg-surface p-1 text-sm text-text shadow-pop-2 transition-[opacity,scale] duration-100 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0',
            className,
          )}
        >
          <BaseSelect.List>{children}</BaseSelect.List>
        </BaseSelect.Popup>
      </BaseSelect.Positioner>
    </BaseSelect.Portal>
  )
}

export function SelectItem({
  className,
  children,
  ...props
}: ComponentProps<typeof BaseSelect.Item>) {
  return (
    <BaseSelect.Item
      className={cn(
        'grid cursor-pointer grid-cols-[1rem_1fr] items-center gap-2 rounded-sm px-2 py-2 text-sm font-bold outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-accent-soft',
        className,
      )}
      {...props}
    >
      <BaseSelect.ItemIndicator className="col-start-1 flex">
        <Check className="size-4" />
      </BaseSelect.ItemIndicator>
      <BaseSelect.ItemText className="col-start-2">{children}</BaseSelect.ItemText>
    </BaseSelect.Item>
  )
}

export default SelectRoot
