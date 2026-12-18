/**
 * HTTP client for the GrainVision api-server (PhilRice-Group-N/api-server).
 *
 * - `VITE_API_BASE_URL`: where the API lives. Leave empty in development: Vite proxies `/v1/*` to the
 *   local backend (see vite.config.ts), so the browser never makes a cross-origin request.
 * - `VITE_USE_MOCKS`: `true` (default) keeps every page on the in-memory demo data. `false` sends the areas
 *   the api-server already serves (see `DATA_SOURCES`) to the real server; the rest stay on demo data until
 *   their endpoints exist.
 *
 * Errors follow the backend's envelope `{ error, message, request_id, details }` (app/errors.py).
 */
export const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')
export const IS_MOCK_AUTH = import.meta.env.DEV && import.meta.env.VITE_AUTH_MODE === 'mock'
export const USE_MOCKS = IS_MOCK_AUTH || import.meta.env.VITE_USE_MOCKS !== 'false'

/**
 * Where each area of the dashboard gets its data. `live` areas use the api-server when mocks are off; the
 * others have no backend endpoints yet and always use demo data. Shown in the API pill's tooltip.
 */
export const DATA_SOURCES: { area: string; live: boolean }[] = [
  { area: 'Sign-in and users', live: !USE_MOCKS },
  { area: 'Cultivars, samples and sessions', live: !USE_MOCKS },
  { area: 'Scan detail', live: !USE_MOCKS },
  { area: 'Results list', live: !USE_MOCKS },
  { area: 'Image upload and grading', live: !USE_MOCKS },
  { area: 'Devices', live: !USE_MOCKS },
  { area: 'Evaluator tasks', live: !USE_MOCKS },
  { area: 'Analytics', live: false },
  { area: 'Suggestions', live: false },
]

export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP status; 0 when the server could not be reached. */
    public status = 0,
    /** Backend error code, e.g. `not_authenticated`, `forbidden`, `validation_error`. */
    public code = 'error',
    public requestId?: string,
    public details: Record<string, unknown> = {},
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

type ErrorEnvelope = { error: string; message: string; request_id: string; details?: Record<string, unknown> }

const isEnvelope = (b: unknown): b is ErrorEnvelope => typeof b === 'object' && b !== null && 'error' in b && 'message' in b

/** Supplies the bearer token once Supabase Auth is wired in. Returns null while logged out. */
let tokenProvider: () => Promise<string | null> | string | null = () => null
export const setTokenProvider = (fn: typeof tokenProvider) => {
  tokenProvider = fn
}

/** Called when an authenticated request gets 401, so the session can be re-checked. */
let onUnauthorized: () => void = () => {}
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn
}

async function send(path: string, init: RequestInit & { auth?: boolean }): Promise<Response> {
  if (IS_MOCK_AUTH) {
    throw new ApiError('Mock mode is offline and cannot reach the real API.', 0, 'mock_mode_offline')
  }
  const { auth = true, headers, ...rest } = init
  const h = new Headers(headers)
  if (auth && !IS_MOCK_AUTH) {
    const token = await tokenProvider()
    if (token) h.set('Authorization', `Bearer ${token}`)
  }

  try {
    return await fetch(`${API_BASE}${path}`, { ...rest, headers: h })
  } catch {
    throw new ApiError('Cannot reach the GrainVision server. Check your connection and try again.', 0, 'network_error')
  }
}

function throwHttpError(res: Response, body: unknown, path: string, auth: boolean): never {
  const requestId = res.headers.get('X-Request-ID') ?? undefined
  // /v1/auth/me handles its own 401 (refresh, then sign out); anything else re-runs that check.
  if (res.status === 401 && auth && path !== '/v1/auth/me') onUnauthorized()
  if (isEnvelope(body)) throw new ApiError(body.message, res.status, body.error, body.request_id ?? requestId, body.details ?? {})
  throw new ApiError(`Request failed (${res.status}).`, res.status, `http_${res.status}`, requestId)
}

export async function request<T>(path: string, init: RequestInit & { json?: unknown; auth?: boolean } = {}): Promise<T> {
  const { json, auth = true, headers, ...rest } = init
  const h = new Headers(headers)
  h.set('Accept', 'application/json')
  if (json !== undefined) h.set('Content-Type', 'application/json')

  const res = await send(path, { ...rest, auth, headers: h, body: json !== undefined ? JSON.stringify(json) : rest.body })
  const body: unknown = res.status === 204 ? null : await res.json().catch(() => null)
  if (res.ok) return body as T
  throwHttpError(res, body, path, auth)
}

/** Downloads a binary asset or file export with the bearer token and the same ApiError handling as `request()`. */
export async function requestBlob(path: string, init: RequestInit & { auth?: boolean } = {}): Promise<Blob> {
  const { auth = true } = init
  const res = await send(path, init)
  if (res.ok) return res.blob()
  const body: unknown = await res.json().catch(() => null)
  throwHttpError(res, body, path, auth)
}
