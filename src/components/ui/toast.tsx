import { Toast as BaseToast } from '@base-ui/react/toast'
import { Check, Info, TriangleAlert, X } from 'lucide-react'
import type { ReactNode } from 'react'

export function AppToastProvider({ children }: { children: ReactNode }) {
  return (
    <BaseToast.Provider timeout={4500} limit={3}>
      {children}
      <BaseToast.Portal>
        <BaseToast.Viewport className="pointer-events-none fixed right-4 bottom-4 max-sm:bottom-20 [html:has([data-save-bar])_&]:bottom-20 z-[120] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2 outline-hidden">
          <ToastList />
        </BaseToast.Viewport>
      </BaseToast.Portal>
    </BaseToast.Provider>
  )
}

function ToastList() {
  const { toasts } = BaseToast.useToastManager()
  return toasts.map((toast) => {
    const type = toast.type ?? 'info'
    const Icon = type === 'success' ? Check : type === 'error' ? TriangleAlert : Info
    return (
      <BaseToast.Root
        key={toast.id}
        toast={toast}
        className="pointer-events-auto flex items-center gap-2.5 rounded-xl bg-[#16140f] py-2.5 pr-2.5 pl-3 text-[#f5f3ee] shadow-[var(--shadow-float)] transition-[opacity,translate] duration-[180ms] data-[ending-style]:translate-y-2 data-[ending-style]:opacity-0 data-[starting-style]:translate-y-2 data-[starting-style]:opacity-0"
      >
        <span
          className={
            type === 'error'
              ? 'grid size-6 shrink-0 place-items-center rounded-lg bg-destructive text-white'
              : 'grid size-6 shrink-0 place-items-center rounded-lg bg-[#c9f25d] text-[#16140f]'
          }
        >
          <Icon className="size-3.5" aria-hidden="true" />
        </span>
        <BaseToast.Content className="flex min-w-0 flex-1 flex-col">
          <BaseToast.Title className="text-[13px] font-semibold leading-snug" />
          <BaseToast.Description className="text-xs text-[#b9b4a7]" />
        </BaseToast.Content>
        <BaseToast.Close
          aria-label="Dismiss notification"
          className="grid size-6 touch:size-11 shrink-0 cursor-pointer place-items-center rounded-md text-[#b9b4a7] hover:bg-white/10 hover:text-white"
        >
          <X className="size-3.5" />
        </BaseToast.Close>
      </BaseToast.Root>
    )
  })
}

export function useToast() {
  const manager = BaseToast.useToastManager()
  return {
    success: (title: string, description?: string) => manager.add({ title, description, type: 'success' }),
    error: (title: string, description?: string) => manager.add({ title, description, type: 'error', priority: 'high' }),
    info: (title: string, description?: string) => manager.add({ title, description, type: 'info' }),
  }
}

export default AppToastProvider
