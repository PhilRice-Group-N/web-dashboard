import { create } from 'zustand'
import { ApiError, request, setTokenProvider, setUnauthorizedHandler } from '@/api/http'
import { queryClient } from '@/lib/queryClient'
import type { AuthProvider } from './provider'
import type { AuthNotice, Me, SessionState } from './types'

/**
 * Session state machine. After any sign-in the dashboard asks the api-server who the user is
 * (`GET /v1/auth/me`) and maps the answer (contract m1-identity, ADR-007 ADR7-7):
 *
 *   200                          → active (role from the server, email from the provider)
 *   403 account_not_provisioned  → pending (signed up, awaiting admin approval)
 *   403 account_inactive         → inactive
 *   401                          → one silent token refresh, then signed out with "session expired"
 *   503 / network                → unavailable (retry)
 */
interface SessionStore {
  state: SessionState
  set: (state: SessionState) => void
}

export const useSession = create<SessionStore>()((set) => ({ state: { status: 'loading' }, set: (state) => set({ state }) }))

let provider: AuthProvider | null = null
let inflight: Promise<SessionState> | null = null
let lastUserId: string | null = null

function clearAuthState() {
  queryClient.clear()
  if (typeof localStorage === 'undefined') return
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('gv-mock-')) localStorage.removeItem(key)
  }
}

export const getProvider = () => {
  if (!provider) throw new Error('Auth provider not configured')
  return provider
}

export function configureAuth(p: AuthProvider) {
  provider = p
  setTokenProvider(() => p.getAccessToken())
  // Any other API call answering 401 (token revoked or expired mid-session) re-runs the check.
  setUnauthorizedHandler(() => void resolveSession())
  p.onChange(() => void resolveSession())
}

const fetchMe = (p: AuthProvider): Promise<Me> => (p.mockMe ? p.mockMe() : request<Me>('/v1/auth/me'))

async function check(p: AuthProvider, force: boolean): Promise<SessionState> {
  const token = await p.getAccessToken()
  if (!token) {
    // Supabase reports SIGNED_OUT on a later task, which re-runs this check after we already stored
    // "session expired" or "signed out". Keep that notice instead of clearing it.
    const cur = useSession.getState().state
    return { status: 'signed_out', notice: cur.status === 'signed_out' ? cur.notice : null }
  }
  const email = (await p.getEmail()) ?? ''

  // Every denial is audited server-side (append-only), so don't ask again about a user we already know is
  // pending or deactivated: sign-in events, focus events and page effects would each cost an audit row.
  // Only an explicit re-check (`force`) asks again.
  const cur = useSession.getState().state
  if (!force && (cur.status === 'pending' || cur.status === 'inactive') && cur.email === email) return cur

  const attempt = async (): Promise<SessionState | 'unauthorized'> => {
    try {
      const me = await fetchMe(p)
      if (!me.is_active) return { status: 'inactive', email }
      return { status: 'active', user: { id: me.id, displayName: me.display_name, email, role: me.role } }
    } catch (e) {
      if (!(e instanceof ApiError)) return { status: 'unavailable', email, message: 'Something went wrong while checking your account.' }
      if (e.status === 401) return 'unauthorized'
      if (e.status === 403 && e.code === 'account_not_provisioned') return { status: 'pending', email }
      if (e.status === 403 && e.code === 'account_inactive') return { status: 'inactive', email }
      return { status: 'unavailable', email, message: e.message }
    }
  }

  let result = await attempt()
  if (result === 'unauthorized' && (await p.refresh())) result = await attempt()
  if (result === 'unauthorized') {
    await p.signOut()
    return { status: 'signed_out', notice: 'expired' }
  }
  return result
}

/**
 * Re-checks the session and updates the store. Concurrent calls share one request. A user already known to be
 * pending or deactivated is not asked about again unless `force` is set (the "Check again" button).
 */
export function resolveSession(force = false): Promise<SessionState> {
  const p = getProvider()
  inflight ??= check(p, force)
    .then((state) => {
      if (state.status === 'active') {
        if (lastUserId !== null && lastUserId !== state.user.id) clearAuthState()
        lastUserId = state.user.id
      } else if (state.status === 'signed_out') {
        if (lastUserId !== null) clearAuthState()
        lastUserId = null
      }
      useSession.getState().set(state)
      return state
    })
    .finally(() => {
      inflight = null
    })
  return inflight
}

/** Resolves once the first check has finished (route guards await this). */
export function sessionReady(): Promise<SessionState> {
  const s = useSession.getState().state
  return s.status === 'loading' ? (inflight ?? resolveSession()) : Promise.resolve(s)
}

export async function signOut(notice: AuthNotice = 'signed_out') {
  await getProvider().signOut()
  lastUserId = null
  clearAuthState()
  useSession.getState().set({ status: 'signed_out', notice })
}

/** The active user, or null. */
export const useCurrentUser = () => useSession((s) => (s.state.status === 'active' ? s.state.user : null))
