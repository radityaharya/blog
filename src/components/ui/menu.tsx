import { Menu as BaseMenu } from '@base-ui/react/menu'
import type { ComponentProps } from 'react'
import { cn } from '#/lib/utils'
import { buttonVariants } from './button'

export const Menu = BaseMenu.Root

export function MenuTrigger({
  className,
  ...props
}: ComponentProps<typeof BaseMenu.Trigger>) {
  return (
    <BaseMenu.Trigger
      className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'cursor-pointer', className)}
      {...props}
    />
  )
}

export function MenuContent({
  children,
  className,
  align = 'end',
  side = 'bottom',
  sideOffset = 6,
}: {
  children: React.ReactNode
  className?: string
  align?: 'start' | 'center' | 'end'
  side?: 'top' | 'bottom' | 'left' | 'right'
  sideOffset?: number
}) {
  return (
    <BaseMenu.Portal>
      <BaseMenu.Positioner side={side} align={align} sideOffset={sideOffset} className="z-[95] outline-hidden">
        <BaseMenu.Popup
          className={cn(
            'min-w-48 origin-[var(--transform-origin)] rounded-md border-2 border-line bg-surface p-1 text-sm text-text shadow-pop-2 transition-[opacity,scale] duration-100 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0',
            className,
          )}
        >
          {children}
        </BaseMenu.Popup>
      </BaseMenu.Positioner>
    </BaseMenu.Portal>
  )
}

export function MenuItem({
  className,
  ...props
}: ComponentProps<typeof BaseMenu.Item>) {
  return (
    <BaseMenu.Item
      className={cn(
        'flex cursor-pointer items-center gap-2 rounded-sm px-2.5 py-2 text-sm font-bold text-text outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-accent-soft [&_svg]:size-4 [&_svg]:shrink-0',
        className,
      )}
      {...props}
    />
  )
}

export function MenuSeparator({ className }: { className?: string }) {
  return <BaseMenu.Separator className={cn('my-1 h-0.5 bg-border', className)} />
}

export function MenuLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <BaseMenu.GroupLabel className={cn('px-2.5 pt-1.5 pb-1 text-xs font-black text-text-3', className)}>
      {children}
    </BaseMenu.GroupLabel>
  )
}

export default Menu
