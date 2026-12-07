import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './http'
import { mock, userErrorMessage } from './users'
import { useSession } from '@/auth/session'

/** The demo admin signs in with the fixture identity id (auth-me-200-active → users-get-200-admin). */
const usersGetFixtureId = () => (fixture('users-get-200-admin').response.body as { id: string }).id

const FIX = join(__dirname, '..', 'auth', '__fixtures__', 'm1-identity', 'fixtures')
type Fixture = { request: { method: string; path: string; body: unknown }; response: { status: number; headers: Record<string, string>; body: unknown } }
const fixture = (name: string) => JSON.parse(readFileSync(join(FIX, `${name}.json`), 'utf8')) as Fixture

const catchErr = async (p: Promise<unknown>) => {
  try {
    await p
  } catch (e) {
    return e as ApiError
  }
  throw new Error('expected the call to fail')
}

describe('mock user store (same rules as api-server)', () => {
  beforeEach(() => mock.reset())

  it('pages users with an opaque cursor and filters by role and status', async () => {
    const first = await mock.listUsers({}, null, 3)
    expect(first.items).toHaveLength(3)
    expect(first.next_after).toBeTruthy()
    const second = await mock.listUsers({}, first.next_after, 3)
    expect(second.items[0]!.id).not.toBe(first.items[0]!.id)

    const admins = await mock.listUsers({ role: 'admin' }, null, 50)
    expect(admins.items.every((u) => u.role === 'admin')).toBe(true)
    const inactive = await mock.listUsers({ is_active: false }, null, 50)
    expect(inactive.items.length).toBeGreaterThan(0)
    expect(inactive.items.every((u) => !u.is_active && u.deactivated_at)).toBe(true)
  })

  it('approving removes the sign-up from pending and adds an active user', async () => {
    const [p] = (await mock.listPending(null, 50)).items
    const u = await mock.approve({ auth_user_id: p!.auth_user_id, expected_email: p!.email, display_name: '  Pending One ', role: 'operator' })
    expect(u).toMatchObject({ display_name: 'Pending One', role: 'operator', is_active: true, version: 1, deactivated_at: null })
    expect((await mock.listPending(null, 50)).items.some((x) => x.auth_user_id === p!.auth_user_id)).toBe(false)

    const again = await catchErr(mock.approve({ auth_user_id: p!.auth_user_id, expected_email: p!.email, display_name: 'X', role: 'operator' }))
    expect(again).toMatchObject({ status: 409, code: 'account_already_exists' })
  })

  it('rejects an approval whose email no longer matches the sign-up', async () => {
    const [p] = (await mock.listPending(null, 50)).items
    const e = await catchErr(mock.approve({ auth_user_id: p!.auth_user_id, expected_email: 'someone.else@example.invalid', display_name: 'X', role: 'operator' }))
    expect(e).toMatchObject({ status: 422, code: 'identity_verification_failed' })
  })

  it('bumps the version on PATCH and rejects a stale expected_version', async () => {
    const [u] = (await mock.listUsers({ role: 'evaluator' }, null, 1)).items
    const renamed = await mock.update(u!.id, { expected_version: u!.version, display_name: 'Evaluator Renamed' })
    expect(renamed.version).toBe(u!.version + 1)
    const stale = await catchErr(mock.update(u!.id, { expected_version: u!.version, role: 'operator' }))
    expect(stale).toMatchObject({ status: 409, code: 'version_conflict', details: { expected_version: u!.version, current_version: u!.version + 1 } })
  })

  it('deactivating sets deactivated_at and reactivating clears it', async () => {
    const [u] = (await mock.listUsers({ role: 'operator', is_active: true }, null, 1)).items
    const off = await mock.update(u!.id, { expected_version: u!.version, is_active: false })
    expect(off.is_active).toBe(false)
    expect(off.deactivated_at).toBeTruthy()
    const on = await mock.update(u!.id, { expected_version: off.version, is_active: true })
    expect(on).toMatchObject({ is_active: true, deactivated_at: null })
  })

  it('never removes the last active admin', async () => {
    const admins = (await mock.listUsers({ role: 'admin', is_active: true }, null, 50)).items
    for (const a of admins.slice(1)) await mock.update(a.id, { expected_version: a.version, is_active: false })
    const last = admins[0]!
    expect(await catchErr(mock.update(last.id, { expected_version: last.version, role: 'researcher' }))).toMatchObject({ status: 409, code: 'last_admin' })
    expect(await catchErr(mock.update(last.id, { expected_version: last.version, is_active: false }))).toMatchObject({ status: 409, code: 'last_admin' })
  })
})

describe('mock store: your own row', () => {
  const store = new Map<string, string>()
  beforeEach(() => {
    mock.reset()
    store.clear()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    })
    store.set('gv-mock-session', JSON.stringify({ email: 'qa.tester@example.com', scenario: 'admin' }))
    const id = usersGetFixtureId()
    useSession.getState().set({ status: 'active', user: { id, displayName: 'Qa Tester', email: 'qa.tester@example.com', role: 'admin' } })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    useSession.getState().set({ status: 'signed_out', notice: null })
  })

  it('shows you with your session name and role, and a rename sticks across reloads', async () => {
    const id = usersGetFixtureId()
    const me = (await mock.listUsers({}, null, 100)).items.find((u) => u.id === id)!
    expect(me).toMatchObject({ display_name: 'Qa Tester', role: 'admin' })

    await mock.update(id, { expected_version: me.version, display_name: 'Qa Tester Renamed' })
    const again = (await mock.listUsers({}, null, 100)).items.find((u) => u.id === id)!
    expect(again.display_name).toBe('Qa Tester Renamed')
    // Later /v1/auth/me answers (demo) carry the new name, so the sidebar updates after resolveSession().
    // Stored by email outside the session, so it survives sign-out and sign-in.
    expect(JSON.parse(store.get('gv-mock-display-names')!)).toEqual({ 'qa.tester@example.com': 'Qa Tester Renamed' })
  })
})

describe('real api-server requests (replayed from the contract fixtures)', () => {
  let api: typeof import('./users')
  let served: Fixture

  beforeEach(async () => {
    vi.resetModules()
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    api = await import('./users')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        // The request must match what the fixture says the dashboard sends.
        expect(init.method ?? 'GET').toBe(served.request.method)
        expect(new URL(url, 'http://x').pathname + new URL(url, 'http://x').search).toBe(served.request.path)
        if (served.request.body !== null) expect(JSON.parse(String(init.body))).toEqual(served.request.body)
        const { status, headers, body } = served.response
        return new Response(JSON.stringify(body), { status, headers })
      }),
    )
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('GET /v1/users?limit=2 returns the page and cursor', async () => {
    served = fixture('users-list-200-admin')
    const page = await api.listUsers({}, null, 2)
    expect(page.items).toHaveLength(2)
    expect(page.next_after).toBe((served.response.body as { next_after: string }).next_after)
  })

  it('GET /v1/pending-accounts?limit=2', async () => {
    served = fixture('pending-accounts-200-admin')
    const page = await api.listPendingAccounts(null, 2)
    expect(page.items.map((p) => p.provider)).toEqual(['email', 'google'])
  })

  it('POST /v1/users approves and unwraps the created user', async () => {
    served = fixture('users-create-L-201')
    const u = await api.approveAccount(served.request.body as Parameters<typeof api.approveAccount>[0])
    expect(u).toMatchObject({ display_name: 'New Operator N', role: 'operator', version: 1 })
  })

  it('PATCH deactivate sends expected_version', async () => {
    served = fixture('users-patch-200-deactivate')
    const id = served.request.path.split('/').pop()!
    const u = await api.updateUser(id, served.request.body as Parameters<typeof api.updateUser>[1])
    expect(u.is_active).toBe(false)
  })

  it.each([
    ['users-patch-409-version-conflict', 'version_conflict', 'patch'],
    ['users-patch-409-last-admin', 'last_admin', 'patch'],
    ['users-create-L-409-already-exists', 'account_already_exists', 'create'],
    ['users-create-L-422-verification-failed', 'identity_verification_failed', 'create'],
    ['users-create-L-503-provider-unavailable', 'auth_provider_unavailable', 'create'],
    ['pending-accounts-403-operator', 'forbidden', 'pending'],
  ])('%s surfaces as ApiError %s with a readable message', async (name, code, kind) => {
    served = fixture(name)
    const call =
      kind === 'patch'
        ? api.updateUser(served.request.path.split('/').pop()!, served.request.body as Parameters<typeof api.updateUser>[1])
        : kind === 'create'
          ? api.approveAccount(served.request.body as Parameters<typeof api.approveAccount>[0])
          : api.listPendingAccounts(null)
    const e = await catchErr(call)
    expect(e.name).toBe('ApiError')
    expect(e.code).toBe(code)
    expect(api.userErrorMessage(e)).not.toBe(e.message)
  })
})

describe('userErrorMessage', () => {
  it('falls back to the server message for unknown codes and explains offline', () => {
    expect(userErrorMessage(new ApiError('Odd thing.', 500, 'odd'))).toBe('Odd thing.')
    expect(userErrorMessage(new ApiError('x', 0, 'network_error'))).toMatch(/can’t reach/i)
  })
})
