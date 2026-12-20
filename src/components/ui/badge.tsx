import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '#/lib/utils'

export const badgeVariants = cva( 'inline-flex h-[22px] items-center gap-1 rounded-xs px-2 text-[11.5px] font-semibold leading-none whitespace-nowrap [&_svg]:size-3',
  {
    variants: {
      tone: {
        neutral: 'bg-muted text-muted-foreground',
        green: 'bg-brand text-brand-foreground',
        yellow: 'bg-warning-soft text-warning',
        pink: 'bg-peach text-[#16140f]',
        cyan: 'bg-aqua text-[#16140f]',
        violet: 'bg-lilac text-[#16140f]',
        accent: 'bg-brand text-brand-foreground',
        ink: 'bg-primary text-primary-foreground',
        danger: 'bg-destructive-soft text-destructive-text',
        outline: 'bg-transparent text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)]',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
)

export function Badge({ className, tone, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />
}

export default Badge
