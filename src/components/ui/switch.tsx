import { Switch as BaseSwitch } from '@base-ui/react/switch'
import { cn } from '#/lib/utils'

export function Switch({
  className,
  ...props
}: Omit<React.ComponentProps<typeof BaseSwitch.Root>, 'className'> & { className?: string }) {
  return (
    <BaseSwitch.Root
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-line bg-sunken shadow-pop-1 transition-colors data-[checked]:bg-accent disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <BaseSwitch.Thumb className="block size-4 translate-x-0.5 rounded-full border-2 border-line bg-surface transition-transform duration-150 data-[checked]:translate-x-5" />
    </BaseSwitch.Root>
  )
}

export default Switch
