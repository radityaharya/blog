import type { ComponentProps } from 'react'
import { cn } from '#/lib/utils'
import { fieldClass } from './input'

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(fieldClass, 'min-h-24 resize-y py-2.5 leading-relaxed touch:text-base', className)} {...props} />
}

export default Textarea
