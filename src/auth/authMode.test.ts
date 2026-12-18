import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { queryClient } from '@/lib/queryClient'
import { getMockScenario } from './mockProvider'
import { configureAuth, resolveSession, signOut, useSession } from './session'
import type { AuthProvider } from './provider'
import { ApiError, setTokenProvider } from '@/api/http'

describe('SEC-ADMIN-WD auth mode & mock isolation', () => {
  const store = new Map<string, string>()

  beforeEach(() => {
    store.clear()
    vi.stubGlobal(
      'localStorage',
      new Proxy(
        {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => void store.set(k, v),
          removeItem: (k: string) => void store.delete(k),
          clear: () => store.clear(),
        },
        {
          ownKeys: () => [...store.keys()],
          getOwnPropertyDescriptor: (_t, k) =>
            typeof k === 'string' && store.has(k) ? { enumerable: true, configurable: true } : undefined,
        },
      ),
    )
    queryClient.clear()
    useSession.setState({ status: 'loading' } as never)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('defaults mock scenario to non-admin', () => {
    expect(getMockScenario()).not.toBe('admin')
    expect(getMockScenario()).toBe('operator')
  })

  it('cannot select mock mode when DEV is false (production config)', async () => {
    vi.resetModules()
    vi.stubEnv('DEV', false)
    vi.stubEnv('VITE_AUTH_MODE', 'mock')
    const mod = await import('./index')
    expect(mod.AUTH_MODE).toBe('supabase')
  })

  it('fails closed when real mode is missing Supabase settings', async () => {
    vi.resetModules()
    vi.stubEnv('DEV', true)
    vi.stubEnv('VITE_AUTH_MODE', 'real')
    vi.stubEnv('VITE_SUPABASE_URL', '')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '')
    const mod = await import('./index')
    expect(mod.AUTH_MODE).toBe('supabase')
    await expect(mod.startAuth()).rejects.toThrow(/Supabase auth is not configured/)
  })

  it('forces USE_MOCKS=true and blocks request, requestBlob, and getHealth from calling fetch in mock mode', async () => {
    vi.resetModules()
    vi.stubEnv('DEV', true)
    vi.stubEnv('VITE_AUTH_MODE', 'mock')
    vi.stubEnv('VITE_USE_MOCKS', 'false')

    const fetchSpy = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchSpy)

    const http = await import('@/api/http')
    const api = await import('@/api/index')
    expect(http.USE_MOCKS).toBe(true)
    expect(http.IS_MOCK_AUTH).toBe(true)
    http.setTokenProvider(() => 'secret-token')

    await expect(http.request('/v1/test')).rejects.toMatchObject({ status: 0, code: 'mock_mode_offline' })
    await expect(http.requestBlob('/v1/test')).rejects.toMatchObject({ status: 0, code: 'mock_mode_offline' })
    await expect(api.getHealth()).rejects.toMatchObject({ status: 0, code: 'mock_mode_offline' })
    expect(fetchSpy).toHaveBeenCalledTimes(0)
  })

  it('sends Authorization header in real mode', async () => {
    vi.resetModules()
    vi.stubEnv('DEV', true)
    vi.stubEnv('VITE_AUTH_MODE', 'real')

    const fetchSpy = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchSpy)

    const http = await import('@/api/http')
    expect(http.IS_MOCK_AUTH).toBe(false)
    http.setTokenProvider(() => 'real-token')
    await http.request('/v1/test')

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const headers = fetchSpy.mock.calls[0]![1]?.headers as Headers
    expect(headers.get('Authorization')).toBe('Bearer real-token')
  })

  it('clears queryClient and gv-mock-* storage on signOut and user change', async () => {
    localStorage.setItem('gv-mock-session', '{"email":"admin@example.com","scenario":"admin"}')
    localStorage.setItem('gv-mock-scenario', 'admin')
    localStorage.setItem('unrelated-key', 'keep')
    queryClient.setQueryData(['admin', 'users'], [{ id: '1' }])

    let currentUser: { id: string; display_name: string; role: 'admin' | 'operator'; is_active: boolean } = {
      id: 'admin-1',
      display_name: 'Admin',
      role: 'admin',
      is_active: true,
    }
    const provider: AuthProvider = {
      kind: 'supabase',
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
      signInWithGoogle: vi.fn(),
      signOut: vi.fn().mockResolvedValue(undefined),
      getAccessToken: vi.fn().mockResolvedValue('tok'),
      getEmail: vi.fn().mockResolvedValue('u@example.com'),
      refresh: vi.fn().mockResolvedValue(false),
      onChange: vi.fn(() => () => {}),
      mockMe: vi.fn(async () => currentUser),
    }

    configureAuth(provider)
    await resolveSession(true)
    expect(useSession.getState().state.status).toBe('active')

    await signOut()
    expect(queryClient.getQueryData(['admin', 'users'])).toBeUndefined()
    expect(localStorage.getItem('gv-mock-session')).toBeNull()
    expect(localStorage.getItem('gv-mock-scenario')).toBeNull()
    expect(localStorage.getItem('unrelated-key')).toBe('keep')

    // Now sign in as admin, then switch to regular user without explicit signOut
    queryClient.setQueryData(['admin', 'users'], [{ id: '1' }])
    localStorage.setItem('gv-mock-scenario', 'admin')
    await resolveSession(true)

    currentUser = { id: 'op-1', display_name: 'Operator', role: 'operator' as const, is_active: true }
    await resolveSession(true)
    expect(queryClient.getQueryData(['admin', 'users'])).toBeUndefined()
    expect(localStorage.getItem('gv-mock-scenario')).toBeNull()
    expect(useSession.getState().state).toMatchObject({ status: 'active', user: { id: 'op-1', role: 'operator' } })
  })

  it('signs out and clears state on 401 from /v1/auth/me', async () => {
    localStorage.setItem('gv-mock-session', '{"email":"a@b.com"}')
    queryClient.setQueryData(['me'], { id: '1' })
    setTokenProvider(() => 'tok')

    const provider: AuthProvider = {
      kind: 'supabase',
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
      signInWithGoogle: vi.fn(),
      signOut: vi.fn().mockResolvedValue(undefined),
      getAccessToken: vi.fn().mockResolvedValue('tok'),
      getEmail: vi.fn().mockResolvedValue('a@b.com'),
      refresh: vi.fn().mockResolvedValue(false),
      onChange: vi.fn(() => () => {}),
      mockMe: vi.fn().mockRejectedValue(new ApiError('Unauthorized', 401, 'not_authenticated')),
    }

    configureAuth(provider)
    const state = await resolveSession(true)
    expect(state).toEqual({ status: 'signed_out', notice: 'expired' })
    expect(provider.signOut).toHaveBeenCalled()
    expect(queryClient.getQueryData(['me'])).toBeUndefined()
    expect(localStorage.getItem('gv-mock-session')).toBeNull()
  })
})
