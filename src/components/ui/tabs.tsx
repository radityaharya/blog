import { Tabs as BaseTabs } from '@base-ui/react/tabs'
import type { ComponentProps } from 'react'
import { cn } from '#/lib/utils'

export const TabsRoot = BaseTabs.Root

export function TabsList({ className, ...props }: ComponentProps<typeof BaseTabs.List>) {
  return (
    <BaseTabs.List
      className={cn(
        'inline-flex flex-wrap items-center gap-1 rounded-md border-2 border-line bg-surface-2 p-1 shadow-pop-1',
        className,
      )}
      {...props}
    />
  )
}

export function TabsTab({ className, ...props }: ComponentProps<typeof BaseTabs.Tab>) {
  return (
    <BaseTabs.Tab
      className={cn(
        'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm px-3 text-sm font-black text-text-2 outline-hidden transition-colors hover:bg-surface hover:text-text focus-visible:outline-3 focus-visible:outline-focus data-[active]:bg-accent data-[active]:text-ink',
        className,
      )}
      {...props}
    />
  )
}

export function TabsPanel({ className, ...props }: ComponentProps<typeof BaseTabs.Panel>) {
  return <BaseTabs.Panel className={cn('outline-hidden', className)} {...props} />
}

export default TabsRoot
