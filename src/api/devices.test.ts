import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './http'
import { ONLINE_WINDOW_MS, deviceErrorMessage, isOnline, mock, toDevice, type DeviceWire } from './devices'
import { useSession } from '@/auth/session'
import type { Role } from '@/auth/types'
import { devices as DEMO_DEVICES } from '@/mocks/seed'

const ME = '11111111-1111-4111-8111-111111111111'
const signIn = (role: Role) => useSession.getState().set({ status: 'active', user: { id: ME, displayName: 'Qa Tester', email: 'qa.tester@example.com', role } })

const catchErr = async (p: Promise<unknown>) => {
  try {
    await p
  } catch (e) {
    return e as ApiError
  }
  throw new Error('expected the call to fail')
}

const DEVICE_ID = '33333333-3333-4333-8333-333333333333'
const NOW = Date.parse('2026-12-13T08:00:00Z')
const wire = (over: Partial<DeviceWire> = {}): DeviceWire => ({
  id: DEVICE_ID,
  display_name: 'Lab Pi',
  hardware_profile: 'raspberry-pi-5',
  hal_mode: 'pi5_conveyor',
  status: 'active',
  last_seen_at: null,
  retired_at: null,
  ...over,
})

describe('online/offline and retired mapping', () => {
  it('is online only when seen within the window', () => {
    expect(ONLINE_WINDOW_MS).toBe(5 * 60_000)
    expect(isOnline(new Date(NOW - ONLINE_WINDOW_MS).toISOString(), NOW)).toBe(true)
    expect(isOnline(new Date(NOW - ONLINE_WINDOW_MS - 1000).toISOString(), NOW)).toBe(false)
    expect(isOnline(null, NOW)).toBe(false)
  })

  it('maps the wire device to the app type without inventing region or telemetry', () => {
    expect(toDevice(wire({ last_seen_at: new Date(NOW - 60_000).toISOString() }), NOW)).toEqual({
      id: DEVICE_ID,
      name: 'Lab Pi',
      status: 'active',
      lastSeen: new Date(NOW - 60_000).toISOString(),
      retiredAt: null,
      hardwareProfile: 'raspberry-pi-5',
      halMode: 'pi5_conveyor',
      region: null,
      registeredAt: null,
      telemetry: null,
    })
    expect(toDevice(wire(), NOW).status).toBe('offline')
  })

  it('shows a retired device as retired even if it was seen recently', () => {
    const d = toDevice(wire({ status: 'retired', retired_at: '2026-12-13T07:59:00Z', last_seen_at: '2026-12-13T07:59:30Z' }), NOW)
    expect(d).toMatchObject({ status: 'retired', retiredAt: '2026-12-13T07:59:00Z' })
  })
})

describe('mock device store (same rules as the api-server)', () => {
  beforeEach(() => {
    mock.reset()
    signIn('admin')
  })

  it('lists the seed devices for staff roles; evaluators and signed-out users are refused', async () => {
    signIn('operator')
    expect((await mock.listDevices()).map((d) => d.id)).toEqual(DEMO_DEVICES.map((d) => d.id))
    signIn('evaluator')
    expect(await catchErr(mock.listDevices())).toMatchObject({ status: 403, code: 'forbidden' })
    useSession.getState().set({ status: 'signed_out', notice: null })
    expect(await catchErr(mock.listDevices())).toMatchObject({ status: 401, code: 'not_authenticated' })
  })

  it.each<Role>(['researcher', 'operator'])('only admins can register, retire or read credentials (%s is refused)', async (role) => {
    signIn(role)
    const id = DEMO_DEVICES[0]!.id
    expect(await catchErr(mock.registerDevice({ display_name: 'X', hardware_profile: 'pi', hal_mode: 'replay' }))).toMatchObject({ status: 403, code: 'forbidden' })
    expect(await catchErr(mock.retireDevice(id))).toMatchObject({ status: 403, code: 'forbidden' })
    expect(await catchErr(mock.listCredentials(id))).toMatchObject({ status: 403, code: 'forbidden' })
  })

  it('registers a device that has never been seen', async () => {
    const d = await mock.registerDevice({ display_name: 'Lab Pi', hardware_profile: 'raspberry-pi-5', hal_mode: 'legacy_pi' })
    expect(d).toMatchObject({ display_name: 'Lab Pi', status: 'active', last_seen_at: null, retired_at: null })
    expect(await mock.getDevice(d.id)).toEqual(d)
    expect(await mock.listCredentials(d.id)).toEqual([])
  })

  it('validates the register body like the server', async () => {
    const long = await catchErr(mock.registerDevice({ display_name: 'x'.repeat(121), hardware_profile: 'pi', hal_mode: 'replay' }))
    expect(long).toMatchObject({ status: 422, code: 'validation_error' })
    const mode = await catchErr(mock.registerDevice({ display_name: 'x', hardware_profile: 'pi', hal_mode: 'usb' as never }))
    expect(mode).toMatchObject({ status: 422, code: 'validation_error' })
  })

  it('retires once, revoking every credential; a second retire is a 409', async () => {
    const id = DEMO_DEVICES[0]!.id
    const d = await mock.retireDevice(id)
    expect(d.status).toBe('retired')
    expect(d.retired_at).not.toBeNull()
    expect((await mock.listCredentials(id)).every((c) => c.revoked_at)).toBe(true)
    expect(await catchErr(mock.retireDevice(id))).toMatchObject({ status: 409, code: 'device_retired' })
  })

  it('answers 404 device_not_found for an unknown device', async () => {
    expect(await catchErr(mock.getDevice(DEVICE_ID))).toMatchObject({ status: 404, code: 'device_not_found' })
    expect(await catchErr(mock.retireDevice(DEVICE_ID))).toMatchObject({ status: 404, code: 'device_not_found' })
    expect(await catchErr(mock.listCredentials(DEVICE_ID))).toMatchObject({ status: 404, code: 'device_not_found' })
  })
})

describe('deviceErrorMessage', () => {
  it('explains 403, 404 and 422 in plain language', () => {
    expect(deviceErrorMessage(new ApiError('This action is not permitted.', 403, 'forbidden'))).toMatch(/limited to admins/)
    expect(deviceErrorMessage(new ApiError('Device not found.', 404, 'device_not_found'))).toMatch(/not found/)
    const v = new ApiError('Request validation failed.', 422, 'validation_error', 'r', {
      errors: [{ loc: ['body', 'display_name'], msg: 'String should have at most 120 characters' }],
    })
    expect(deviceErrorMessage(v)).toBe('Check the form: String should have at most 120 characters')
    expect(deviceErrorMessage(new ApiError('Request validation failed.', 422, 'validation_error'))).toBe('Check the form and try again.')
  })

  it('covers retired devices, offline and unknown codes', () => {
    expect(deviceErrorMessage(new ApiError('Device is retired.', 409, 'device_retired'))).toMatch(/already retired/)
    expect(deviceErrorMessage(new ApiError('x', 0, 'network_error'))).toMatch(/can’t reach/i)
    expect(deviceErrorMessage(new ApiError('Odd thing.', 500, 'odd'))).toBe('Odd thing.')
  })
})

describe('real api-server requests', () => {
  let api: typeof import('./devices')
  let calls: { method: string; path: string; body: unknown }[]
  let reply: { status: number; body: unknown }

  beforeEach(async () => {
    vi.resetModules()
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    api = await import('./devices')
    calls = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push({ method: init.method ?? 'GET', path: new URL(url, 'http://x').pathname, body: init.body ? JSON.parse(String(init.body)) : undefined })
        return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'Content-Type': 'application/json' } })
      }),
    )
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('GET /v1/devices returns the plain list, mapped for the page', async () => {
    reply = { status: 200, body: [wire({ last_seen_at: new Date().toISOString() }), wire({ id: 'retired-1', status: 'retired', retired_at: '2026-12-01T00:00:00Z' })] }
    expect(await api.listDevices()).toMatchObject([
      { id: DEVICE_ID, status: 'active', region: null, telemetry: null },
      { id: 'retired-1', status: 'retired' },
    ])
    expect(calls).toEqual([{ method: 'GET', path: '/v1/devices', body: undefined }])
  })

  it('GET /v1/devices/{id}', async () => {
    reply = { status: 200, body: wire() }
    expect(await api.getDevice(DEVICE_ID)).toEqual(wire())
    expect(calls).toEqual([{ method: 'GET', path: `/v1/devices/${DEVICE_ID}`, body: undefined }])
  })

  it('POST /v1/devices sends only the contract fields, trimmed', async () => {
    reply = { status: 201, body: wire() }
    await api.registerDevice({ display_name: '  Lab Pi ', hardware_profile: ' raspberry-pi-5 ', hal_mode: 'pi5_conveyor' })
    expect(calls).toEqual([{ method: 'POST', path: '/v1/devices', body: { display_name: 'Lab Pi', hardware_profile: 'raspberry-pi-5', hal_mode: 'pi5_conveyor' } }])
  })

  it('POST /v1/devices/{id}/retire has no body', async () => {
    reply = { status: 200, body: wire({ status: 'retired', retired_at: '2026-12-13T08:00:00Z' }) }
    expect((await api.retireDevice(DEVICE_ID)).status).toBe('retired')
    expect(calls).toEqual([{ method: 'POST', path: `/v1/devices/${DEVICE_ID}/retire`, body: undefined }])
  })

  it('GET /v1/devices/{id}/credentials', async () => {
    const cred = { id: 'c1', device_id: DEVICE_ID, created_by_user_id: ME, created_at: '2026-12-01T00:00:00Z', expires_at: null, revoked_at: null }
    reply = { status: 200, body: [cred] }
    expect(await api.listCredentials(DEVICE_ID)).toEqual([cred])
    expect(calls).toEqual([{ method: 'GET', path: `/v1/devices/${DEVICE_ID}/credentials`, body: undefined }])
  })

  it.each([
    [403, 'forbidden', /limited to admins/],
    [404, 'device_not_found', /not found/],
    [409, 'device_retired', /already retired/],
  ])('a %i %s envelope becomes an ApiError with a readable message', async (status, code, text) => {
    reply = { status, body: { error: code, message: 'Server text.', request_id: 'req-1', details: {} } }
    const e = await catchErr(api.retireDevice(DEVICE_ID))
    expect(e.name).toBe('ApiError')
    expect(e).toMatchObject({ status, code, requestId: 'req-1' })
    expect(api.deviceErrorMessage(e)).toMatch(text)
  })
})
