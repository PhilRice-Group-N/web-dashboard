/**
 * Capture devices: api-server routes (app/routers/v1/devices.py, app/schemas/devices.py).
 *   GET  /v1/devices                       list, not paged                admin, researcher, operator
 *   GET  /v1/devices/{id}                  one device                     admin, researcher, operator
 *   POST /v1/devices                       register a device              admin
 *   POST /v1/devices/{id}/retire           retire it (revokes credentials) admin
 *   GET  /v1/devices/{id}/credentials      credential metadata            admin
 * Shapes stay in the wire format (snake_case). The server rejects unknown fields, so only these are sent.
 *
 * Registering a device returns no token: credentials are enrolled on the server with the api-server's
 * `scripts/provision_device.py`. Revoking a credential (`DELETE …/credentials/{id}`) waits until CORS allows
 * DELETE (api-server#53), so it is not exposed here.
 *
 * The server has no heartbeat, telemetry or region: online/offline comes from `last_seen_at`, which updates on
 * authenticated device requests (at most once a minute). With `USE_MOCKS` the same rules run against an
 * in-memory store seeded from src/mocks/seed.ts, which also keeps the demo region and telemetry.
 */
import { useSession } from '@/auth/session'
import type { Role } from '@/auth/types'
import { devices as DEMO_DEVICES } from '@/mocks/seed'
import { ApiError, USE_MOCKS, request } from './http'
import type { Device } from './types'
import { mockLatency, newId } from './util'

export type HalMode = 'replay' | 'legacy_pi' | 'pi5_conveyor'

export const HAL_MODES: HalMode[] = ['pi5_conveyor', 'legacy_pi', 'replay']

export const HAL_MODE_LABEL: Record<HalMode, string> = {
  pi5_conveyor: 'Pi 5 conveyor',
  legacy_pi: 'Legacy Pi NoIR rig',
  replay: 'Replay (saved images)',
}

/** Field length limit from the contract. */
export const DISPLAY_NAME_MAX = 120

/** A device counts as online when the server saw it within this window. */
export const ONLINE_WINDOW_MS = 5 * 60_000

export interface DeviceWire {
  id: string
  display_name: string
  hardware_profile: string
  hal_mode: string
  /** `active` or `retired`. */
  status: string
  last_seen_at: string | null
  retired_at: string | null
}

export interface DeviceCredential {
  id: string
  device_id: string
  created_by_user_id: string
  created_at: string
  expires_at: string | null
  revoked_at: string | null
}

export interface RegisterDeviceInput {
  display_name: string
  hardware_profile: string
  hal_mode: HalMode
}

// ---------- Mapping ----------

export function isOnline(lastSeenAt: string | null, now = Date.now()): boolean {
  if (!lastSeenAt) return false
  const t = Date.parse(lastSeenAt)
  return !Number.isNaN(t) && now - t <= ONLINE_WINDOW_MS
}

/** Wire device → app `Device`. Region, telemetry and registration time are not served, so they stay null. */
export function toDevice(w: DeviceWire, now = Date.now()): Device {
  const retired = w.status === 'retired' || w.retired_at != null
  return {
    id: w.id,
    name: w.display_name,
    status: retired ? 'retired' : isOnline(w.last_seen_at, now) ? 'active' : 'offline',
    lastSeen: w.last_seen_at,
    retiredAt: w.retired_at,
    hardwareProfile: w.hardware_profile,
    halMode: w.hal_mode,
    region: null,
    registeredAt: null,
    telemetry: null,
  }
}

/** Demo mode keeps the seed's region, telemetry and registration time. */
function withDemoExtras(d: Device): Device {
  const seed = DEMO_DEVICES.find((s) => s.id === d.id)
  return seed ? { ...d, region: seed.region, telemetry: d.status === 'active' ? seed.telemetry : null, registeredAt: seed.registeredAt } : d
}

// ---------- Public API ----------

/** Every device (live or demo) as app `Device`s, retired ones included. */
export async function listDevices(): Promise<Device[]> {
  const rows = await listDeviceRows()
  const now = Date.now()
  return rows.map((w) => (USE_MOCKS ? withDemoExtras(toDevice(w, now)) : toDevice(w, now)))
}

export function listDeviceRows(): Promise<DeviceWire[]> {
  if (USE_MOCKS) return mock.listDevices()
  return request('/v1/devices')
}

export function getDevice(id: string): Promise<DeviceWire> {
  if (USE_MOCKS) return mock.getDevice(id)
  return request(`/v1/devices/${encodeURIComponent(id)}`)
}

export function registerDevice(input: RegisterDeviceInput): Promise<DeviceWire> {
  const body: RegisterDeviceInput = { display_name: input.display_name.trim(), hardware_profile: input.hardware_profile.trim(), hal_mode: input.hal_mode }
  if (USE_MOCKS) return mock.registerDevice(body)
  return request('/v1/devices', { method: 'POST', json: body })
}

export function retireDevice(id: string): Promise<DeviceWire> {
  if (USE_MOCKS) return mock.retireDevice(id)
  return request(`/v1/devices/${encodeURIComponent(id)}/retire`, { method: 'POST' })
}

export function listCredentials(deviceId: string): Promise<DeviceCredential[]> {
  if (USE_MOCKS) return mock.listCredentials(deviceId)
  return request(`/v1/devices/${encodeURIComponent(deviceId)}/credentials`)
}

/** Plain-language message for device errors (falls back to the server's own message). */
export function deviceErrorMessage(e: unknown): string {
  if (!(e instanceof ApiError)) return e instanceof Error ? e.message : 'Something went wrong. Try again.'
  switch (e.code) {
    case 'forbidden':
      return 'Your role is not allowed to do this. Registering and retiring devices, and viewing credentials, is limited to admins.'
    case 'device_not_found':
      return 'This device was not found. It may have been removed; refresh the list.'
    case 'device_retired':
      return 'This device is already retired.'
    case 'database_unavailable':
      return 'The database is temporarily unavailable. Try again in a moment.'
    case 'validation_error': {
      const first = (e.details.errors as { msg?: string }[] | undefined)?.[0]?.msg
      return first ? `Check the form: ${first.replace(/^Value error, /, '')}` : 'Check the form and try again.'
    }
    default:
      return e.status === 0 ? 'Can’t reach the GrainVision server. Check your connection and try again.' : e.message
  }
}

// ---------- Mock (development) ----------

const fail = (status: number, code: string, message: string, details: Record<string, unknown> = {}): never => {
  throw new ApiError(message, status, code, `mock-${newId().slice(0, 8)}`, details)
}
const invalid = (loc: string[], msg: string) => fail(422, 'validation_error', 'Request validation failed.', { errors: [{ type: 'value_error', loc, msg }] })

const CAN_READ: Role[] = ['admin', 'researcher', 'operator']
const ADMIN: Role[] = ['admin']

function principal(allowed: Role[]): { id: string; role: Role } {
  const s = useSession.getState().state
  if (s.status !== 'active') return fail(401, 'not_authenticated', 'Authentication required.')
  if (!allowed.includes(s.user.role)) return fail(403, 'forbidden', 'This action is not permitted.')
  return { id: s.user.id, role: s.user.role }
}

const DEMO_ADMIN = '0d000000-0000-4000-8000-0000000000aa'
const DAY = 86_400_000

function seedDevices(): DeviceWire[] {
  return DEMO_DEVICES.map((d, i) => ({
    id: d.id,
    display_name: d.name,
    hardware_profile: d.hardwareProfile ?? 'raspberry-pi-5',
    hal_mode: d.halMode ?? (i === 0 ? 'pi5_conveyor' : 'legacy_pi'),
    status: 'active',
    last_seen_at: d.lastSeen,
    retired_at: null,
  }))
}

function seedCredentials(): DeviceCredential[] {
  const now = Date.now()
  return DEMO_DEVICES.flatMap((d, i) => {
    const created = Date.parse(d.registeredAt ?? new Date(now - 30 * DAY).toISOString())
    const cred = (n: number, createdAt: number, revokedAt: number | null): DeviceCredential => ({
      id: `0c0000${i}${n}-0000-4000-8000-000000000000`,
      device_id: d.id,
      created_by_user_id: DEMO_ADMIN,
      created_at: new Date(createdAt).toISOString(),
      expires_at: new Date(createdAt + 90 * DAY).toISOString(),
      revoked_at: revokedAt == null ? null : new Date(revokedAt).toISOString(),
    })
    // The first device rotated its credential once; the replaced one is revoked.
    return i === 0 ? [cred(1, created, created + 60 * DAY), cred(2, created + 60 * DAY, null)] : [cred(1, created, null)]
  })
}

export const mock = (() => {
  let rows: DeviceWire[] = []
  let credentials: DeviceCredential[] = []
  /** Seed devices that were online keep a simulated heartbeat, so the demo fleet doesn't drift offline. */
  const heartbeat = new Set(DEMO_DEVICES.filter((d) => d.status === 'active').map((d) => d.id))
  const beat = () => {
    const at = new Date(Date.now() - 60_000).toISOString()
    for (const d of rows) if (heartbeat.has(d.id) && d.status === 'active') d.last_seen_at = at
  }

  const reset = () => {
    rows = seedDevices()
    credentials = seedCredentials()
  }
  reset()

  const find = (id: string) => rows.find((d) => d.id === id) ?? fail(404, 'device_not_found', 'Device not found.')

  return {
    reset,
    async listDevices(): Promise<DeviceWire[]> {
      await mockLatency()
      principal(CAN_READ)
      beat()
      return structuredClone(rows)
    },
    async getDevice(id: string): Promise<DeviceWire> {
      await mockLatency()
      principal(CAN_READ)
      beat()
      return structuredClone(find(id))
    },
    async registerDevice(input: RegisterDeviceInput): Promise<DeviceWire> {
      await mockLatency()
      principal(ADMIN)
      if (input.display_name.length < 1) invalid(['body', 'display_name'], 'String should have at least 1 character')
      if (input.display_name.length > DISPLAY_NAME_MAX) invalid(['body', 'display_name'], `String should have at most ${DISPLAY_NAME_MAX} characters`)
      if (input.hardware_profile.length < 1) invalid(['body', 'hardware_profile'], 'String should have at least 1 character')
      if (!HAL_MODES.includes(input.hal_mode)) invalid(['body', 'hal_mode'], "String should match pattern '^(replay|legacy_pi|pi5_conveyor)$'")
      const d: DeviceWire = { id: newId(), ...input, status: 'active', last_seen_at: null, retired_at: null }
      rows.push(d)
      return structuredClone(d)
    },
    async retireDevice(id: string): Promise<DeviceWire> {
      await mockLatency()
      principal(ADMIN)
      const d = find(id)
      if (d.status === 'retired') fail(409, 'device_retired', 'Device is retired.')
      const at = new Date().toISOString()
      d.status = 'retired'
      d.retired_at = at
      for (const c of credentials) if (c.device_id === id && !c.revoked_at) c.revoked_at = at
      return structuredClone(d)
    },
    async listCredentials(deviceId: string): Promise<DeviceCredential[]> {
      await mockLatency()
      principal(ADMIN)
      find(deviceId)
      return structuredClone(credentials.filter((c) => c.device_id === deviceId))
    },
  }
})()
