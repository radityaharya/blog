import { Tabs as BaseTabs } from '@base-ui/react/tabs'
import type { ComponentProps } from 'react'
import { cn } from '#/lib/utils'

export const TabsRoot = BaseTabs.Root

export function TabsList({ className, ...props }: ComponentProps<typeof BaseTabs.List>) {
  return (
    <BaseTabs.List
      className={cn('inline-flex flex-wrap items-center gap-0.5 rounded-lg bg-muted p-[3px]', className)}
      {...props}
    />
  )
}

export function TabsTab({ className, ...props }: ComponentProps<typeof BaseTabs.Tab>) {
  return (
    <BaseTabs.Tab
      className={cn( 'inline-flex h-[30px] cursor-pointer items-center gap-1.5 rounded-sm px-3.5 text-[13px] font-medium text-muted-foreground outline-hidden transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-[active]:bg-card data-[active]:font-semibold data-[active]:text-foreground data-[active]:shadow-[var(--shadow-press)]',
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
