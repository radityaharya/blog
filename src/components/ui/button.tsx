import { Button as BaseButton } from '@base-ui/react/button'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '#/lib/utils'

/** Ink by default, `brand` (lime) for the single most important action on a view. */
export const buttonVariants = cva( 'pressable inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap font-sans font-semibold leading-none no-underline select-none disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-3.5 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-transparent text-foreground shadow-[inset_0_0_0_1px_var(--input)] hover:bg-muted',
        primary: 'bg-brand text-brand-foreground hover:opacity-90',
        ink: 'bg-primary text-primary-foreground hover:opacity-90',
        ghost: 'bg-transparent text-foreground hover:bg-muted',
        danger: 'bg-destructive text-white hover:opacity-90',
        link: 'h-auto bg-transparent p-0 text-brand-text underline underline-offset-3 hover:opacity-80',
      },
      size: {
        sm: 'h-8 rounded-sm px-[11px] text-[12.5px]',
        md: 'h-9 rounded-md px-3.5 text-[13px]',
        lg: 'h-11 rounded-lg px-[18px] text-sm',
        icon: 'size-8 rounded-sm p-0', 'icon-sm': 'size-7 rounded-sm p-0',
      },
    },
    defaultVariants: { variant: 'default', size: 'md' },
  },
)

export type ButtonProps = ComponentProps<typeof BaseButton> & VariantProps<typeof buttonVariants>

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <BaseButton className={cn(buttonVariants({ variant, size }), className)} {...props} />
}
