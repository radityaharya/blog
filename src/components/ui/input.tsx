import { Input as BaseInput } from '@base-ui/react/input'
import type { ComponentProps } from 'react'
import { cn } from '#/lib/utils'

export const fieldClass = 'w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-0 placeholder:text-muted-foreground focus:border-ring focus:shadow-[0_0_0_3px_rgba(201,242,93,0.55)] disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive-text'

export function Input({ className, ...props }: ComponentProps<typeof BaseInput>) {
  return <BaseInput className={cn(fieldClass, 'h-10 touch:h-11 touch:text-base', className)} {...props} />
}

export default Input
