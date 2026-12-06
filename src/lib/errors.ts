import { ApiError } from '@/api/http'

export interface ErrorInfo {
  title: string
  body: string
  /** Worth offering a Retry button (network, server-side or unknown failures). */
  retryable: boolean
  /** Backend request id, so a user can quote it when reporting the problem. */
  requestId?: string
}

/**
 * Turns any thrown value into user-facing copy, following the api-server error envelope
 * (`error`, `message`, `request_id`). `what` names the thing being loaded, e.g. "results".
 */
export function describeError(e: unknown, what = 'this page'): ErrorInfo {
  if (e instanceof ApiError) {
    const base = { requestId: e.requestId }
    if (e.status === 0) return { ...base, title: 'Can’t reach the GrainVision server', body: 'Check your connection, then try again.', retryable: true }
    if (e.status === 401) return { ...base, title: 'Your session expired', body: 'Log in again to continue.', retryable: false }
    if (e.status === 403) return { ...base, title: 'You don’t have access', body: `Your role can’t open ${what}. Ask an admin if you need it.`, retryable: false }
    if (e.status === 404) return { ...base, title: 'Not found', body: `We couldn’t find ${what}. It may have been removed, or the link is wrong.`, retryable: false }
    if (e.status === 400 || e.status === 409 || e.status === 422) return { ...base, title: 'The server rejected the request', body: e.message, retryable: false }
    if (e.status === 503)
      return { ...base, title: 'GrainVision is temporarily unavailable', body: 'The server or database is busy or restarting. Try again in a moment.', retryable: true }
    return { ...base, title: `Couldn’t load ${what}`, body: e.message, retryable: true }
  }
  const msg = e instanceof Error ? e.message : ''
  return { title: `Couldn’t load ${what}`, body: msg || 'Something went wrong. Try again.', retryable: true }
}

/** React Query retry policy: retry once for network and server errors, never for 4xx (they won't change on retry). */
export function shouldRetry(failureCount: number, e: unknown) {
  if (e instanceof ApiError && e.status >= 400 && e.status < 500) return false
  return failureCount < 1
}
