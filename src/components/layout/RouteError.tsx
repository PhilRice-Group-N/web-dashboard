import { useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { AlertTriangle, Home, RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { describeError } from '@/lib/errors'

/** A page's code failed to download — usually because a new version was deployed while the tab was open. */
const isChunkLoadError = (e: unknown) =>
  e instanceof Error && /dynamically imported module|Importing a module script failed|Loading chunk|error loading dynamically/i.test(e.message)

/**
 * Shown when a page's loader or render throws, instead of a blank screen.
 * Retry re-runs the loaders; a stale-deploy chunk error asks for a full reload.
 */
export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter()
  const stale = isChunkLoadError(error)
  const info = stale ? { title: 'GrainVision was updated', body: 'Reload the page to get the latest version.', retryable: true, requestId: undefined } : describeError(error)

  const retry = () => {
    if (stale) return window.location.reload()
    reset()
    void router.invalidate()
  }

  return (
    <div role="alert" className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 p-6 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-[color-mix(in_oklab,var(--danger)_12%,var(--surface))] text-danger">
        <AlertTriangle className="size-5" />
      </span>
      <h1 className="font-serif text-2xl sm:text-3xl">{info.title}</h1>
      <p className="max-w-md text-sm text-fg-muted">{info.body}</p>
      {info.requestId && <p className="font-mono text-[11px] text-fg-muted">Request ID: {info.requestId}</p>}
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {info.retryable && (
          <Button size="sm" onClick={retry}>
            <RotateCw /> {stale ? 'Reload' : 'Try again'}
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => (window.location.href = '/')}>
          <Home /> Home
        </Button>
      </div>
    </div>
  )
}
