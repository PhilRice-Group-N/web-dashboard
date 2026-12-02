import type { ReactNode } from 'react'
import { Dialog } from 'radix-ui'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useIsMobile } from '@/lib/useMediaQuery'

/**
 * Side sheet on desktop, bottom sheet on phones.
 * Used for the scan preview drawer, analytics filters and add-chart panels.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  width = 'sm:max-w-md',
  headerActions,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  width?: string
  headerActions?: ReactNode
}) {
  const mobile = useIsMobile()
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="anim-overlay fixed inset-0 z-50 bg-forest/40 backdrop-blur-[2px]" />
        <Dialog.Content
          className={cn(
            'fixed z-50 flex flex-col bg-surface shadow-2xl focus:outline-none',
            mobile
              ? 'anim-sheet-up inset-x-0 bottom-0 max-h-[92dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)]'
              : cn('anim-sheet-right inset-y-0 right-0 w-full border-l border-border', width),
          )}
        >
          {mobile && <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-border" />}
          <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div className="min-w-0">
              <Dialog.Title className="font-serif text-lg">{title}</Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-0.5 text-xs text-fg-muted">{description}</Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">{typeof title === 'string' ? title : 'Panel'}</Dialog.Description>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {headerActions}
              <Dialog.Close className="flex size-8 items-center justify-center rounded-md border border-border text-fg-muted hover:bg-muted" aria-label="Close">
                <X className="size-4" />
              </Dialog.Close>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="border-t border-border px-5 py-4">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="anim-overlay fixed inset-0 z-50 bg-forest/40 backdrop-blur-[2px]" />
        <Dialog.Content className="anim-modal fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-surface p-5 shadow-2xl focus:outline-none">
          <Dialog.Title className="font-serif text-xl">{title}</Dialog.Title>
          <Dialog.Description className={cn('mt-1 text-xs text-fg-muted', !description && 'sr-only')}>{description ?? title}</Dialog.Description>
          <div className="mt-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
