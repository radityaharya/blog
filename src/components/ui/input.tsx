import { Input as BaseInput } from '@base-ui/react/input'
import type { ComponentProps } from 'react'
import { cn } from '#/lib/utils'

export const fieldClass =
  'w-full rounded-md border-2 border-line bg-surface px-3 text-sm font-bold text-text shadow-pop-1 transition-shadow placeholder:font-medium placeholder:text-text-3 hover:shadow-pop-2 focus:shadow-pop-2 disabled:cursor-not-allowed disabled:opacity-50'

export function Input({ className, ...props }: ComponentProps<typeof BaseInput>) {
  return <BaseInput className={cn(fieldClass, 'h-10', className)} {...props} />
}

export default Input
