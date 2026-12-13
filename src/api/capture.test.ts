import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './http'
import { captureErrorMessage, mock } from './capture'
import { useSession } from '@/auth/session'
import type { Role } from '@/auth/types'
import { MOCK_CULTIVARS } from '@/mocks/seed'

const ME = '11111111-1111-4111-8111-111111111111'
const signIn = (role: Role, id = ME) => useSession.getState().set({ status: 'active', user: { id, displayName: 'Qa Tester', email: 'qa.tester@example.com', role } })

const catchErr = async (p: Promise<unknown>) => {
  try {
    await p
  } catch (e) {
    return e as ApiError
  }
  throw new Error('expected the call to fail')
}

const RC222 = MOCK_CULTIVARS[0]!.cultivar_id
const RC216 = MOCK_CULTIVARS[1]!.cultivar_id
const id = (n: number) => `22222222-2222-4222-8222-${String(n).padStart(12, '0')}`
const T = '2026-12-08T09:30:00.000Z'

describe('mock capture store (same rules as api-server D7)', () => {
  beforeEach(() => {
    mock.reset()
    signIn('operator')
  })

  it('lists the seeded cultivars with cursor paging', async () => {
    const first = await mock.listCultivars(null, 3)
    expect(first.items.map((c) => c.nsic_code)).toEqual(['NSIC Rc 222', 'NSIC Rc 216', 'NSIC Rc 160'])
    const rest = await mock.listCultivars(first.next_after, 3)
    expect(rest.items).toHaveLength(1)
    expect(rest.next_after).toBeNull()
  })

  it('only admins and researchers can add cultivars, and NSIC codes are unique', async () => {
    expect(await catchErr(mock.createCultivar({ nsic_code: 'NSIC Rc 300' }))).toMatchObject({ status: 403, code: 'forbidden' })
    signIn('researcher')
    const c = await mock.createCultivar({ nsic_code: 'NSIC Rc 300', common_name: 'Test name' })
    expect(c).toMatchObject({ nsic_code: 'NSIC Rc 300', common_name: 'Test name', grain_type: null })
    const dup = await catchErr(mock.createCultivar({ nsic_code: 'NSIC Rc 300' }))
    expect(dup).toMatchObject({ status: 409, code: 'cultivar_exists', details: { cultivar_id: c.cultivar_id } })
  })

  it('evaluators and signed-out users cannot use capture routes', async () => {
    signIn('evaluator')
    expect(await catchErr(mock.listSamples(null, 10, false))).toMatchObject({ status: 403, code: 'forbidden' })
    useSession.getState().set({ status: 'signed_out', notice: null })
    expect(await catchErr(mock.listSamples(null, 10, false))).toMatchObject({ status: 401, code: 'not_authenticated' })
  })

  it('needs a cultivar unless the sample is a pilot', async () => {
    const e = await catchErr(mock.createSample({ sample_id: id(1), sample_code: 'S-1', is_pilot: false }))
    expect(e).toMatchObject({ status: 422, code: 'validation_error' })
    expect(captureErrorMessage(e)).toContain('A non-pilot sample requires cultivar_id.')
    const pilot = await mock.createSample({ sample_id: id(2), sample_code: 'S-2', is_pilot: true })
    expect(pilot).toMatchObject({ cultivar_id: null, is_pilot: true, created_by_user_id: ME, archived_at: null })
  })

  it('rejects unknown cultivars and duplicate sample codes', async () => {
    const missing = await catchErr(mock.createSample({ sample_id: id(1), sample_code: 'S-1', is_pilot: false, cultivar_id: id(99) }))
    expect(missing).toMatchObject({ status: 422, code: 'missing_dependency', details: { field: 'cultivar_id' } })
    const dup = await catchErr(mock.createSample({ sample_id: id(2), sample_code: 'GV-DEMO-0001', is_pilot: false, cultivar_id: RC222 }))
    expect(dup).toMatchObject({ status: 409, code: 'sample_code_exists' })
    expect(captureErrorMessage(dup)).toMatch(/already used/)
  })

  it('a retried registration returns the saved sample; a changed one is refused', async () => {
    const body = { sample_id: id(5), sample_code: 'S-5', is_pilot: false, cultivar_id: RC222 }
    const first = await mock.createSample(body)
    const again = await mock.createSample(body)
    expect(again).toEqual(first)
    expect((await mock.listSamples(null, 100, false)).items.filter((s) => s.sample_code === 'S-5')).toHaveLength(1)
    expect(await catchErr(mock.createSample({ ...body, cultivar_id: RC216 }))).toMatchObject({ status: 409, code: 'immutable_record' })
    signIn('operator', id(77))
    expect(await catchErr(mock.createSample(body))).toMatchObject({ status: 403, code: 'forbidden' })
  })

  it('dataset replay sessions need no device; other sources do', async () => {
    const [sample] = (await mock.listSamples(null, 1, false)).items
    const needsDevice = await catchErr(mock.createSession({ session_id: id(1), sample_id: sample!.sample_id, capture_source: 'pi5_conveyor_v2', started_at: T }))
    expect(needsDevice).toMatchObject({ status: 422, code: 'validation_error' })
    expect(captureErrorMessage(needsDevice)).toContain('A capture device is required for this source.')
    const s = await mock.createSession({ session_id: id(2), sample_id: sample!.sample_id, capture_source: 'dataset_replay', started_at: T })
    expect(s).toMatchObject({ device_id: null, capture_source: 'dataset_replay', started_at: T, created_by_user_id: ME, created_by_device_id: null })
    expect(await mock.getSession(id(2))).toEqual(s)
  })

  it('checks the sample, its cultivar, the device and the time zone', async () => {
    const [sample] = (await mock.listSamples(null, 1, false)).items // GV-DEMO-0001, NSIC Rc 222
    const base = { sample_id: sample!.sample_id, capture_source: 'dataset_replay' as const, started_at: T }
    expect(await catchErr(mock.createSession({ ...base, session_id: id(1), sample_id: id(99) }))).toMatchObject({ status: 404, code: 'not_found' })
    expect(await catchErr(mock.createSession({ ...base, session_id: id(2), cultivar_id: RC216 }))).toMatchObject({ status: 409, code: 'cultivar_mismatch' })
    expect(await catchErr(mock.createSession({ ...base, session_id: id(3), cultivar_id: null }))).toMatchObject({ status: 409, code: 'cultivar_mismatch' })
    expect(await mock.createSession({ ...base, session_id: id(4), cultivar_id: RC222 })).toMatchObject({ sample_id: sample!.sample_id })
    expect(await catchErr(mock.createSession({ ...base, session_id: id(5), device_id: id(50) }))).toMatchObject({
      status: 422,
      code: 'missing_dependency',
      details: { field: 'device_id' },
    })
    expect(await catchErr(mock.createSession({ ...base, session_id: id(6), started_at: '2026-12-08T09:30:00' }))).toMatchObject({ status: 422, code: 'validation_error' })
  })

  it('a retried session returns the saved one; a changed one is refused', async () => {
    const [sample] = (await mock.listSamples(null, 1, false)).items
    const body = { session_id: id(8), sample_id: sample!.sample_id, capture_source: 'dataset_replay' as const, started_at: T, notes: 'first' }
    const first = await mock.createSession(body)
    expect(await mock.createSession(body)).toEqual(first)
    expect(await catchErr(mock.createSession({ ...body, notes: 'changed' }))).toMatchObject({ status: 409, code: 'immutable_record' })
  })

  it('getSession restricts operators to sessions they created or operate, while admins and researchers can read any', async () => {
    const [sample] = (await mock.listSamples(null, 1, false)).items
    const session = await mock.createSession({ session_id: id(9), sample_id: sample!.sample_id, capture_source: 'dataset_replay', started_at: T })

    // Creator operator can read it.
    expect(await mock.getSession(session.session_id)).toEqual(session)

    // Another operator who neither created nor operates the session gets 403 forbidden.
    const OTHER_OP = id(77)
    signIn('operator', OTHER_OP)
    expect(await catchErr(mock.getSession(session.session_id))).toMatchObject({ status: 403, code: 'forbidden' })

    // Assigning that operator as the session's operator grants access.
    mock.setSessionOperator(session.session_id, OTHER_OP)
    expect(await mock.getSession(session.session_id)).toEqual(session)

    // A third operator is still refused.
    signIn('operator', id(78))
    expect(await catchErr(mock.getSession(session.session_id))).toMatchObject({ status: 403, code: 'forbidden' })

    // Admin and researcher can always read any session.
    signIn('admin', id(90))
    expect(await mock.getSession(session.session_id)).toEqual(session)
    signIn('researcher', id(91))
    expect(await mock.getSession(session.session_id)).toEqual(session)

    // Unknown session still returns 404.
    signIn('operator', id(78))
    expect(await catchErr(mock.getSession(id(999)))).toMatchObject({ status: 404, code: 'not_found' })
  })
})

describe('capture requests to the real api-server', () => {
  let api: typeof import('./capture')
  let calls: { method: string; path: string; body: unknown }[]
  let reply: (path: string) => { status: number; body: unknown }

  beforeEach(async () => {
    vi.resetModules()
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    api = await import('./capture')
    calls = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        const u = new URL(url, 'http://x')
        const path = u.pathname + u.search
        calls.push({ method: init.method ?? 'GET', path, body: init.body ? JSON.parse(String(init.body)) : null })
        const { status, body } = reply(path)
        return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'X-Request-ID': 'req-1' } })
      }),
    )
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('follows the cursor to load every cultivar', async () => {
    const c = (n: number) => ({ cultivar_id: id(n), nsic_code: `NSIC Rc ${n}`, common_name: null, grain_type: null, created_at: T })
    reply = (path) => (path.includes('after=') ? { status: 200, body: { items: [c(2)], next_after: null } } : { status: 200, body: { items: [c(1)], next_after: 'cur1' } })
    const all = await api.listAllCultivars()
    expect(all.map((x) => x.nsic_code)).toEqual(['NSIC Rc 1', 'NSIC Rc 2'])
    expect(calls.map((x) => x.path)).toEqual(['/v1/cultivars?limit=1000', '/v1/cultivars?after=cur1&limit=1000'])
  })

  it('POST /v1/cultivars sends only the contract fields', async () => {
    reply = () => ({ status: 201, body: { cultivar_id: id(1), nsic_code: 'NSIC Rc 9', common_name: null, grain_type: null, created_at: T } })
    await api.createCultivar({ nsic_code: 'NSIC Rc 9', common_name: null, grain_type: null })
    expect(calls[0]).toEqual({ method: 'POST', path: '/v1/cultivars', body: { nsic_code: 'NSIC Rc 9' } })
  })

  it('POST /v1/samples generates sample_id and leaves out empty optional fields', async () => {
    reply = () => ({ status: 201, body: {} })
    await api.createSample({ sample_code: 'S-1', is_pilot: true, cultivar_id: null, provenance_note: '' })
    const body = calls[0]!.body as Record<string, unknown>
    expect(Object.keys(body).sort()).toEqual(['is_pilot', 'sample_code', 'sample_id'])
    expect(body.sample_id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it('GET /v1/samples only sends include_archived when asked', async () => {
    reply = () => ({ status: 200, body: { items: [], next_after: null } })
    await api.listSamples({ limit: 1000 })
    await api.listSamples({ includeArchived: true })
    expect(calls.map((x) => x.path)).toEqual(['/v1/samples?limit=1000', '/v1/samples?include_archived=true'])
  })

  it('POST /v1/sessions only sends cultivar_id when it is given', async () => {
    reply = () => ({ status: 201, body: {} })
    await api.createSession({ session_id: id(1), sample_id: id(2), capture_source: 'dataset_replay', started_at: T, notes: '' })
    expect(calls[0]!.body).toEqual({ session_id: id(1), sample_id: id(2), capture_source: 'dataset_replay', started_at: T })
    await api.createSession({ session_id: id(3), sample_id: id(2), capture_source: 'dataset_replay', started_at: T, cultivar_id: RC222 })
    expect(calls[1]!.body).toMatchObject({ cultivar_id: RC222 })
  })

  it('turns the error envelope into an ApiError with a plain message', async () => {
    reply = () => ({ status: 409, body: { error: 'sample_code_exists', message: 'Sample code already exists.', request_id: 'req-9', details: { sample_id: id(4) } } })
    const e = await catchErr(api.createSample({ sample_code: 'GV-1', is_pilot: true }))
    expect(e).toMatchObject({ name: 'ApiError', status: 409, code: 'sample_code_exists', requestId: 'req-9', details: { sample_id: id(4) } })
    expect(api.captureErrorMessage(e)).toMatch(/already used/)
  })
})
