import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '#/lib/utils'

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-black leading-tight whitespace-nowrap [&_svg]:size-3',
  {
    variants: {
      tone: {
        neutral: 'border-2 border-line bg-surface-2 text-text',
        green: 'tile-sm bg-green',
        yellow: 'tile-sm bg-yellow',
        pink: 'tile-sm bg-pink',
        cyan: 'tile-sm bg-cyan',
        violet: 'tile-sm bg-violet',
        accent: 'tile-sm bg-accent',
        outline: 'border-2 border-line bg-transparent text-text-2',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
)

export function Badge({
  className,
  tone,
  ...props
}: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />
}

export default Badge
