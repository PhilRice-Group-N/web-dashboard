import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthProvider } from './provider'
import { configureAuth, resolveSession, signOut, useSession } from './session'

/**
 * Drives the real HTTP path (`request('/v1/auth/me')`) with responses taken verbatim from the
 * api-server contract fixtures, and checks which screen the dashboard would show.
 */
type Fixture = { response: { status: number; headers: Record<string, string>; body: unknown } }
const fixture = (name: string) => JSON.parse(readFileSync(join(__dirname, '__fixtures__/m1-identity/fixtures', `${name}.json`), 'utf8')) as Fixture
const reply = (f: Fixture) => new Response(JSON.stringify(f.response.body), { status: f.response.status, headers: f.response.headers })

/** `deferEvents` mimics Supabase: auth events reach listeners on a later task (setTimeout), not synchronously. */
function fakeProvider(opts: { token?: string | null; refreshTo?: string | null; deferEvents?: boolean } = {}) {
  const listeners = new Set<() => void>()
  const p = {
    kind: 'supabase' as const,
    token: opts.token === undefined ? 'token-1' : opts.token,
    signedOut: false,
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    signInWithGoogle: vi.fn(),
    signOut: vi.fn(async () => {
      p.signedOut = true
      p.token = null
      if (opts.deferEvents) listeners.forEach((cb) => setTimeout(cb, 0))
    }),
    getAccessToken: vi.fn(async () => p.token),
    refresh: vi.fn(async () => (opts.refreshTo === undefined ? null : opts.refreshTo)),
    getEmail: vi.fn(async () => 'person@example.invalid'),
    onChange: (cb: () => void) => {
      listeners.add(cb)
      return () => void listeners.delete(cb)
    },
  }
  return p satisfies AuthProvider
}

const fetchMock = vi.fn<typeof fetch>()
beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  useSession.setState({ state: { status: 'loading' } })
})
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

describe('session against GET /v1/auth/me fixtures', () => {
  it('no token → signed out without calling the API', async () => {
    configureAuth(fakeProvider({ token: null }))
    expect(await resolveSession()).toEqual({ status: 'signed_out', notice: null })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends the bearer token to /v1/auth/me', async () => {
    configureAuth(fakeProvider())
    fetchMock.mockResolvedValueOnce(reply(fixture('auth-me-200-active')))
    await resolveSession()
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('/v1/auth/me')
    expect(new Headers(init!.headers).get('Authorization')).toBe('Bearer token-1')
  })

  it.each([
    ['auth-me-200-active', 'researcher'],
    ['auth-me-200-evaluator', 'evaluator'],
    ['auth-me-200-stale-known-key', null],
  ])('%s → active with the server-assigned role', async (name, role) => {
    configureAuth(fakeProvider())
    const f = fixture(name)
    fetchMock.mockResolvedValueOnce(reply(f))
    const s = await resolveSession()
    const body = f.response.body as { id: string; display_name: string; role: string }
    expect(s).toEqual({ status: 'active', user: { id: body.id, displayName: body.display_name, email: 'person@example.invalid', role: role ?? body.role } })
    expect(useSession.getState().state).toEqual(s)
  })

  it('403 account_not_provisioned → awaiting approval', async () => {
    configureAuth(fakeProvider())
    fetchMock.mockResolvedValueOnce(reply(fixture('auth-me-403-not-provisioned')))
    expect(await resolveSession()).toEqual({ status: 'pending', email: 'person@example.invalid' })
  })

  it('403 account_inactive → deactivated', async () => {
    configureAuth(fakeProvider())
    fetchMock.mockResolvedValueOnce(reply(fixture('auth-me-403-inactive')))
    expect(await resolveSession()).toEqual({ status: 'inactive', email: 'person@example.invalid' })
  })

  it.each(['auth-me-401-expired', 'auth-me-401-invalid', 'auth-me-401-malformed', 'auth-me-401-missing', 'auth-me-401-unknown-kid-success-cooldown'])(
    '%s with a failed refresh → signed out, "session expired"',
    async (name) => {
      const p = fakeProvider({ refreshTo: null })
      configureAuth(p)
      fetchMock.mockResolvedValueOnce(reply(fixture(name)))
      expect(await resolveSession()).toEqual({ status: 'signed_out', notice: 'expired' })
      expect(p.refresh).toHaveBeenCalledOnce()
      expect(p.signedOut).toBe(true)
    },
  )

  it('"session expired" survives the SIGNED_OUT event Supabase fires after signOut()', async () => {
    configureAuth(fakeProvider({ refreshTo: null, deferEvents: true }))
    fetchMock.mockResolvedValueOnce(reply(fixture('auth-me-401-expired')))
    await resolveSession()
    await new Promise((r) => setTimeout(r, 10)) // let the deferred event re-run the check
    expect(useSession.getState().state).toEqual({ status: 'signed_out', notice: 'expired' })
  })

  it('the "signed out" notice survives the deferred SIGNED_OUT event', async () => {
    configureAuth(fakeProvider({ deferEvents: true }))
    fetchMock.mockResolvedValueOnce(reply(fixture('auth-me-200-active')))
    await resolveSession()
    await signOut()
    await new Promise((r) => setTimeout(r, 10))
    expect(useSession.getState().state).toEqual({ status: 'signed_out', notice: 'signed_out' })
  })

  it('401 then a successful refresh → retries once and stays signed in', async () => {
    const p = fakeProvider({ refreshTo: 'token-2' })
    configureAuth(p)
    fetchMock.mockResolvedValueOnce(reply(fixture('auth-me-401-expired'))).mockResolvedValueOnce(reply(fixture('auth-me-200-active')))
    const s = await resolveSession()
    expect(s.status).toBe('active')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(p.signedOut).toBe(false)
  })

  it.each([
    'auth-me-503-database-unavailable',
    'auth-me-503-keys-unavailable',
    'auth-me-503-stale-grace-expired',
    'auth-me-503-unknown-kid-failed-cooldown',
    'auth-me-503-unknown-kid-outage',
  ])('%s → unavailable with the server message, still signed in', async (name) => {
    const p = fakeProvider()
    configureAuth(p)
    const f = fixture(name)
    fetchMock.mockResolvedValueOnce(reply(f))
    const s = await resolveSession()
    expect(s).toEqual({ status: 'unavailable', email: 'person@example.invalid', message: (f.response.body as { message: string }).message })
    expect(p.signedOut).toBe(false)
  })

  it('network failure → unavailable', async () => {
    configureAuth(fakeProvider())
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    expect((await resolveSession()).status).toBe('unavailable')
  })

  it('concurrent checks share one request', async () => {
    configureAuth(fakeProvider())
    fetchMock.mockResolvedValue(reply(fixture('auth-me-200-active')))
    await Promise.all([resolveSession(), resolveSession(), resolveSession()])
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('a user already known to be pending is not asked again, unless forced', async () => {
    configureAuth(fakeProvider())
    fetchMock.mockImplementation(async () => reply(fixture('auth-me-403-not-provisioned')))
    expect((await resolveSession()).status).toBe('pending')
    expect((await resolveSession()).status).toBe('pending')
    expect(fetchMock).toHaveBeenCalledOnce()
    await resolveSession(true)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
