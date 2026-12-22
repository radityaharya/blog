import { Switch as BaseSwitch } from '@base-ui/react/switch'
import { cn } from '#/lib/utils'

export function Switch({
  className,
  ...props
}: Omit<React.ComponentProps<typeof BaseSwitch.Root>, 'className'> & { className?: string }) {
  return (
    <BaseSwitch.Root
      className={cn( 'relative inline-flex h-[22px] w-9 shrink-0 cursor-pointer items-center rounded-full bg-muted shadow-[inset_0_0_0_1px_var(--input)] transition-colors data-[checked]:bg-primary data-[checked]:shadow-none disabled:cursor-not-allowed disabled:opacity-50 after:absolute after:-inset-x-1 after:-inset-y-[11px]',
        className,
      )}
      {...props}
    >
      <BaseSwitch.Thumb className="block size-4 translate-x-[3px] rounded-full bg-card shadow-[0_0_0_1px_var(--input)] transition-transform duration-[120ms] data-[checked]:translate-x-[17px] data-[checked]:bg-brand data-[checked]:shadow-none" />
    </BaseSwitch.Root>
  )
}

export default Switch
