import { Button as BaseButton } from '@base-ui/react/button'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '#/lib/utils'

/**
 * shadcn-style Button on Base UI, re-skinned as a "pressable sticker":
 * ink outline, hard offset shadow, lifts on hover, presses flat on click.
 */
export const buttonVariants = cva(
  'pressable inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap border-2 border-line font-black leading-none no-underline select-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-surface text-text shadow-pop-2 hover:bg-highlight',
        primary: 'bg-accent text-ink shadow-pop-2 hover:bg-yellow',
        ink: 'bg-ink text-paper border-ink shadow-[4px_4px_0_var(--accent)] hover:bg-[#3a2b4d] dark:bg-paper dark:text-ink dark:border-paper',
        ghost: 'border-transparent bg-transparent shadow-none hover:bg-surface-2 hover:border-line active:!translate-0',
        danger: 'bg-red text-ink shadow-pop-2 hover:bg-[#ff7a8e]',
        link: 'border-0 bg-transparent p-0 shadow-none ink-link h-auto hover:!translate-0',
      },
      size: {
        sm: 'h-8 rounded-md px-3 text-xs',
        md: 'h-10 rounded-md px-4 text-sm',
        lg: 'h-12 rounded-lg px-6 text-base',
        icon: 'size-9 rounded-md p-0 shadow-pop-1',
        'icon-sm': 'size-7 rounded-md p-0 shadow-pop-1 [&_svg]:size-3.5',
      },
    },
    defaultVariants: { variant: 'default', size: 'md' },
  },
)

export type ButtonProps = ComponentProps<typeof BaseButton> & VariantProps<typeof buttonVariants>

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <BaseButton className={cn(buttonVariants({ variant, size }), className)} {...props} />
}
