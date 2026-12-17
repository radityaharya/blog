import { Toast as BaseToast } from '@base-ui/react/toast'
import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react'
import type { ReactNode } from 'react'

export function AppToastProvider({ children }: { children: ReactNode }) {
  return (
    <BaseToast.Provider timeout={4500} limit={3}>
      {children}
      <BaseToast.Portal>
        <BaseToast.Viewport className="pointer-events-none fixed right-4 bottom-4 z-[120] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2 outline-hidden">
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
    const Icon = type === 'success' ? CheckCircle2 : type === 'error' ? TriangleAlert : Info
    const colored = type === 'success' || type === 'error'
    return (
      <BaseToast.Root
        key={toast.id}
        toast={toast}
        className="pointer-events-auto flex items-start gap-2.5 rounded-lg border-2 border-line bg-surface p-3 text-text shadow-pop-2 transition-[opacity,translate] duration-200 data-[ending-style]:translate-x-4 data-[ending-style]:opacity-0 data-[starting-style]:translate-x-4 data-[starting-style]:opacity-0 data-[type=error]:bg-red data-[type=error]:text-ink data-[type=success]:bg-green data-[type=success]:text-ink"
      >
        <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <BaseToast.Content className="flex min-w-0 flex-1 flex-col gap-0.5">
          <BaseToast.Title className="text-sm font-black leading-snug" />
          <BaseToast.Description
            className={colored ? 'text-xs font-bold text-ink/80' : 'text-xs text-text-2'}
          />
        </BaseToast.Content>
        <BaseToast.Close
          aria-label="Dismiss notification"
          className={colored
            ? 'grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-ink hover:bg-ink/10'
            : 'grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-text-2 hover:bg-surface-2 hover:text-text'}
        >
          <X className="size-4" />
        </BaseToast.Close>
      </BaseToast.Root>
    )
  })
}

export function useToast() {
  const manager = BaseToast.useToastManager()
  return {
    success: (title: string, description?: string) =>
      manager.add({ title, description, type: 'success' }),
    error: (title: string, description?: string) =>
      manager.add({ title, description, type: 'error', priority: 'high' }),
    info: (title: string, description?: string) =>
      manager.add({ title, description, type: 'info' }),
  }
}

export default AppToastProvider
