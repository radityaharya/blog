import { Button as BaseButton } from '@base-ui/react/button'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '#/lib/utils'

/** Ink by default, `brand` (lime) for the single most important action on a view. */
const buttonBase = cva( 'pressable group/btn inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap font-sans font-semibold leading-none no-underline select-none active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-3.5 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-transparent text-foreground shadow-[inset_0_0_0_1px_var(--input)] hover:bg-muted',
        primary: 'bg-brand text-brand-foreground hover:opacity-90',
        ink: 'bg-primary text-primary-foreground hover:opacity-90',
        ghost: 'bg-transparent text-foreground hover:bg-muted',
        // Buttons that sit on the lime panel: fixed colours, identical in light and dark.
        onLime: 'bg-[#16140F] text-[#F5F3EE] hover:opacity-90',
        onLimeGhost: 'bg-transparent text-[#16140F] hover:bg-black/10',
        danger: 'bg-destructive text-white hover:opacity-90',
        link: 'h-auto bg-transparent p-0 text-brand-text underline underline-offset-3 hover:opacity-80',
      },
      size: {
        sm: 'h-8 rounded-sm px-[11px] text-[12.5px] touch:h-11 touch:px-3.5 touch:text-[13px]',
        md: 'h-9 rounded-md px-3.5 text-[13px] touch:h-11',
        lg: 'h-11 rounded-lg px-[18px] text-sm',
        // Main actions on public pages.
        xl: 'h-12 rounded-lg px-5 text-[15px] [&_svg]:size-4',
        icon: 'size-8 rounded-sm p-0 touch:size-11 touch:[&_svg]:size-[18px]',
        'icon-sm': 'size-7 rounded-sm p-0 touch:size-11 touch:[&_svg]:size-[18px]',
      },
    },
    defaultVariants: { variant: 'default', size: 'md' },
  },
)

type ButtonVariantProps = VariantProps<typeof buttonBase> & { className?: string }

/** Wraps the cva result in twMerge so `className` overrides win regardless of stylesheet order. */
export function buttonVariants({ className, ...props }: ButtonVariantProps = {}) {
  return cn(buttonBase(props), className)
}

export type ButtonProps = ComponentProps<typeof BaseButton> & VariantProps<typeof buttonBase>

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <BaseButton
      className={(state) => cn(buttonBase({ variant, size }), typeof className === 'function' ? className(state) : className)}
      {...props}
    />
  )
}
