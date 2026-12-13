/**
 * Capture registry: api-server M2 routes (provisional contract D7, app/schemas/capture.py).
 *   GET  /v1/cultivars            list (cursor paging)            admin, researcher, operator
 *   POST /v1/cultivars            add a cultivar                  admin, researcher
 *   GET  /v1/samples              list (include_archived)         admin, researcher, operator
 *   GET  /v1/samples/{id}         one sample                      admin, researcher, operator
 *   POST /v1/samples              register a physical sample      admin, researcher, operator
 *   GET  /v1/sessions/{id}        one capture session             admin, researcher, operator
 *   POST /v1/sessions             start a capture session         admin, researcher, operator
 * Shapes stay in the wire format (snake_case). The server rejects unknown fields, so only these are sent.
 *
 * The dashboard generates `sample_id` and `session_id` itself: if a request is retried after a dropped
 * connection, the server returns the record it already saved instead of creating a second one.
 *
 * With `USE_MOCKS` the same rules run against an in-memory store (src/mocks/seed.ts cultivars).
 */
import { useSession } from '@/auth/session'
import type { Role } from '@/auth/types'
import { MOCK_CULTIVARS } from '@/mocks/seed'
import { ApiError, USE_MOCKS, request } from './http'
import { mockLatency, mockPage, newId, qs, type Page } from './util'

export type CaptureSource = 'dataset_replay' | 'legacy_rpi_noir' | 'pi5_conveyor_v2'

export const CAPTURE_SOURCE_LABEL: Record<CaptureSource, string> = {
  dataset_replay: 'Dataset replay (saved images)',
  legacy_rpi_noir: 'Legacy Pi NoIR rig',
  pi5_conveyor_v2: 'Pi 5 conveyor (v2)',
}

/** Field length limits from the contract. */
export const NOTE_MAX = 2000

export interface Cultivar {
  cultivar_id: string
  nsic_code: string
  common_name: string | null
  grain_type: string | null
  created_at: string
}

export interface CreateCultivarInput {
  nsic_code: string
  common_name?: string | null
  grain_type?: string | null
}

export interface Sample {
  sample_id: string
  sample_code: string
  cultivar_id: string | null
  is_pilot: boolean
  provenance_note: string | null
  created_by_user_id: string
  created_at: string
  archived_at: string | null
}

export interface CreateSampleInput {
  /** Generated when omitted. Reuse it when retrying the same registration. */
  sample_id?: string
  sample_code: string
  /** Required unless `is_pilot`. */
  cultivar_id?: string | null
  is_pilot: boolean
  provenance_note?: string | null
}

export interface CaptureSession {
  session_id: string
  sample_id: string
  device_id: string | null
  capture_source: CaptureSource
  started_at: string
  notes: string | null
  created_by_user_id: string | null
  created_by_display_name?: string | null
  created_by_device_id: string | null
  created_at: string
}

export interface CreateSessionInput {
  /** Generated when omitted. Reuse it when retrying the same session. */
  session_id?: string
  sample_id: string
  capture_source: CaptureSource
  /** Required unless `capture_source` is `dataset_replay`. */
  device_id?: string | null
  /** ISO 8601 with a time zone. */
  started_at: string
  notes?: string | null
  /** Optional cross-check: must equal the sample's cultivar when sent. */
  cultivar_id?: string | null
}

// ---------- Public API ----------

export function listCultivars(after?: string | null, limit?: number): Promise<Page<Cultivar>> {
  if (USE_MOCKS) return mock.listCultivars(after, limit ?? 100)
  return request(`/v1/cultivars${qs({ after, limit })}`)
}

/** Every cultivar, following the cursor (1000 per page). For pickers. */
export async function listAllCultivars(): Promise<Cultivar[]> {
  const all: Cultivar[] = []
  let after: string | null = null
  for (let i = 0; i < 20; i++) {
    const page: Page<Cultivar> = await listCultivars(after, 1000)
    all.push(...page.items)
    if (!page.next_after) break
    after = page.next_after
  }
  return all
}

export function createCultivar(input: CreateCultivarInput): Promise<Cultivar> {
  const body = { nsic_code: input.nsic_code, common_name: input.common_name ?? undefined, grain_type: input.grain_type ?? undefined }
  if (USE_MOCKS) return mock.createCultivar(body)
  return request('/v1/cultivars', { method: 'POST', json: body })
}

export function listSamples(opts: { after?: string | null; limit?: number; includeArchived?: boolean } = {}): Promise<Page<Sample>> {
  if (USE_MOCKS) return mock.listSamples(opts.after, opts.limit ?? 100, opts.includeArchived ?? false)
  return request(`/v1/samples${qs({ after: opts.after, limit: opts.limit, include_archived: opts.includeArchived || undefined })}`)
}

export function getSample(id: string): Promise<Sample> {
  if (USE_MOCKS) return mock.getSample(id)
  return request(`/v1/samples/${encodeURIComponent(id)}`)
}

export function createSample(input: CreateSampleInput): Promise<Sample> {
  const body = {
    sample_id: input.sample_id ?? newId(),
    sample_code: input.sample_code,
    cultivar_id: input.cultivar_id ?? undefined,
    is_pilot: input.is_pilot,
    provenance_note: input.provenance_note || undefined,
  }
  if (USE_MOCKS) return mock.createSample(body)
  return request('/v1/samples', { method: 'POST', json: body })
}

export function getSession(id: string): Promise<CaptureSession> {
  if (USE_MOCKS) return mock.getSession(id)
  return request(`/v1/sessions/${encodeURIComponent(id)}`)
}

export function createSession(input: CreateSessionInput): Promise<CaptureSession> {
  // `cultivar_id` is only sent when given: the server compares it with the sample's cultivar whenever the key
  // is present (even as null), so an explicit null would fail for a sample that has one.
  const body: Record<string, unknown> = {
    session_id: input.session_id ?? newId(),
    sample_id: input.sample_id,
    capture_source: input.capture_source,
    device_id: input.device_id ?? undefined,
    started_at: input.started_at,
    notes: input.notes || undefined,
  }
  if (input.cultivar_id !== undefined) body.cultivar_id = input.cultivar_id
  if (USE_MOCKS) return mock.createSession(body as unknown as CreateSessionInput & { session_id: string })
  return request('/v1/sessions', { method: 'POST', json: body })
}

/** Plain-language message for capture errors (falls back to the server's own message). */
export function captureErrorMessage(e: unknown): string {
  if (!(e instanceof ApiError)) return e instanceof Error ? e.message : 'Something went wrong. Try again.'
  switch (e.code) {
    case 'cultivar_exists':
      return 'A cultivar with this NSIC code already exists. Pick it from the list.'
    case 'sample_code_exists':
      return 'This sample code is already used. Enter a different code, or pick the existing sample.'
    case 'missing_dependency':
      return e.details.field === 'device_id' ? 'That device is not registered on the server.' : 'That cultivar no longer exists. Refresh the list and pick another.'
    case 'cultivar_mismatch':
      return 'The cultivar does not match the sample’s cultivar.'
    case 'sample_archived':
      return 'This sample is archived, so no new sessions can be started for it.'
    case 'immutable_record':
      return 'This record was already saved with different details. Start again to create a new one.'
    case 'not_found':
      return 'The sample or session was not found. Refresh and try again.'
    case 'forbidden':
      return 'Your role is not allowed to do this. Adding cultivars is limited to admins and researchers.'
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
const now = () => new Date().toISOString()

const CAN_USE: Role[] = ['admin', 'researcher', 'operator']
const CAN_ADD_CULTIVAR: Role[] = ['admin', 'researcher']

/** The signed-in demo account. Capture routes need an approved staff account, like the real server. */
function principal(allowed: Role[]): { id: string; role: Role } {
  const s = useSession.getState().state
  if (s.status !== 'active') return fail(401, 'not_authenticated', 'Authentication required.')
  if (!allowed.includes(s.user.role)) return fail(403, 'forbidden', 'This action is not permitted.')
  return { id: s.user.id, role: s.user.role }
}

const DEMO_CREATOR = '0d000000-0000-4000-8000-0000000000aa'

function seedSamples(): Sample[] {
  const rows: [string, string | null, boolean, string | null][] = [
    ['GV-DEMO-0001', MOCK_CULTIVARS[0]!.cultivar_id, false, 'Demo sample from the NSIC dataset.'],
    ['GV-DEMO-0002', MOCK_CULTIVARS[1]!.cultivar_id, false, null],
    ['PILOT-0001', null, true, 'Pilot run to tune the feeder settings.'],
  ]
  return rows.map(([code, cultivar_id, is_pilot, note], i) => ({
    sample_id: `0e000000-0000-4000-8000-00000000000${i + 1}`,
    sample_code: code,
    cultivar_id,
    is_pilot,
    provenance_note: note,
    created_by_user_id: DEMO_CREATOR,
    created_at: `2026-12-0${i + 1}T09:00:00.000000Z`,
    archived_at: null,
  }))
}

export const mock = (() => {
  let cultivars: Cultivar[] = []
  let samples: Sample[] = []
  let sessions: (CaptureSession & { _cultivar_checked?: boolean; _operator_user_id?: string | null })[] = []

  const reset = () => {
    cultivars = MOCK_CULTIVARS.map((c) => ({ ...c }))
    samples = seedSamples()
    sessions = []
  }
  reset()

  return {
    reset,
    /** Sets the internal `operator_user_id` on a mock session (for operator-access tests). */
    setSessionOperator(sessionId: string, operatorUserId: string | null) {
      const s = sessions.find((x) => x.session_id === sessionId)
      if (s) s._operator_user_id = operatorUserId
    },
    async listCultivars(after: string | null | undefined, limit: number): Promise<Page<Cultivar>> {
      await mockLatency()
      principal(CAN_USE)
      return mockPage(cultivars, after, limit)
    },
    async createCultivar(input: CreateCultivarInput): Promise<Cultivar> {
      await mockLatency()
      principal(CAN_ADD_CULTIVAR)
      const existing = cultivars.find((c) => c.nsic_code === input.nsic_code)
      if (existing) fail(409, 'cultivar_exists', 'Cultivar already exists.', { cultivar_id: existing.cultivar_id })
      const c: Cultivar = { cultivar_id: newId(), nsic_code: input.nsic_code, common_name: input.common_name ?? null, grain_type: input.grain_type ?? null, created_at: now() }
      cultivars.push(c)
      return structuredClone(c)
    },
    async listSamples(after: string | null | undefined, limit: number, includeArchived: boolean): Promise<Page<Sample>> {
      await mockLatency()
      principal(CAN_USE)
      return mockPage(
        samples.filter((s) => includeArchived || !s.archived_at),
        after,
        limit,
      )
    },
    async getSample(id: string): Promise<Sample> {
      await mockLatency()
      principal(CAN_USE)
      const s = samples.find((x) => x.sample_id === id)
      return s ? structuredClone(s) : fail(404, 'not_found', 'Sample was not found.')
    },
    async createSample(input: CreateSampleInput & { sample_id: string }): Promise<Sample> {
      await mockLatency()
      const me = principal(CAN_USE)
      if (!input.is_pilot && !input.cultivar_id) invalid(['body'], 'Value error, A non-pilot sample requires cultivar_id.')
      if ((input.provenance_note ?? '').length > NOTE_MAX) invalid(['body', 'provenance_note'], `String should have at most ${NOTE_MAX} characters`)
      const replay = samples.find((s) => s.sample_id === input.sample_id)
      if (replay) {
        if (replay.created_by_user_id !== me.id) fail(403, 'forbidden', 'This action is not permitted.')
        const same =
          replay.sample_code === input.sample_code &&
          replay.cultivar_id === (input.cultivar_id ?? null) &&
          replay.is_pilot === input.is_pilot &&
          replay.provenance_note === (input.provenance_note ?? null)
        return same ? structuredClone(replay) : fail(409, 'immutable_record', 'This sample identity is immutable.')
      }
      if (input.cultivar_id && !cultivars.some((c) => c.cultivar_id === input.cultivar_id))
        fail(422, 'missing_dependency', 'A referenced record was not found.', { field: 'cultivar_id' })
      const taken = samples.find((s) => s.sample_code === input.sample_code)
      if (taken) fail(409, 'sample_code_exists', 'Sample code already exists.', { sample_id: taken.sample_id })
      const s: Sample = {
        sample_id: input.sample_id,
        sample_code: input.sample_code,
        cultivar_id: input.cultivar_id ?? null,
        is_pilot: input.is_pilot,
        provenance_note: input.provenance_note ?? null,
        created_by_user_id: me.id,
        created_at: now(),
        archived_at: null,
      }
      samples.push(s)
      return structuredClone(s)
    },
    async getSession(id: string): Promise<CaptureSession> {
      await mockLatency()
      const me = principal(CAN_USE)
      const s = sessions.find((x) => x.session_id === id)
      if (!s) return fail(404, 'not_found', 'Session was not found.')
      if (me.role === 'operator' && s.created_by_user_id !== me.id && s._operator_user_id !== me.id) {
        fail(403, 'forbidden', 'This action is not permitted.')
      }
      const { _cultivar_checked: _, _operator_user_id: _op, ...out } = s
      return structuredClone(out)
    },
    async createSession(input: CreateSessionInput & { session_id: string }): Promise<CaptureSession> {
      await mockLatency()
      const me = principal(CAN_USE)
      if (!input.device_id && input.capture_source !== 'dataset_replay') invalid(['body', 'device_id'], 'A capture device is required for this source.')
      if (Number.isNaN(Date.parse(input.started_at)) || !/(Z|[+-]\d\d:\d\d)$/.test(input.started_at)) invalid(['body', 'started_at'], 'Input should have timezone info')
      if ((input.notes ?? '').length > NOTE_MAX) invalid(['body', 'notes'], `String should have at most ${NOTE_MAX} characters`)
      const replay = sessions.find((s) => s.session_id === input.session_id)
      if (replay) {
        if (replay.created_by_user_id !== me.id) fail(403, 'forbidden', 'This action is not permitted.')
        const same =
          replay.sample_id === input.sample_id &&
          replay.capture_source === input.capture_source &&
          replay.device_id === (input.device_id ?? null) &&
          Date.parse(replay.started_at) === Date.parse(input.started_at) &&
          replay.notes === (input.notes ?? null)
        if (!same) fail(409, 'immutable_record', 'This session identity is immutable.')
      }
      const sample = samples.find((s) => s.sample_id === input.sample_id)
      if (!sample) return fail(404, 'not_found', 'Sample was not found.')
      if ('cultivar_id' in input && input.cultivar_id !== sample.cultivar_id) fail(409, 'cultivar_mismatch', 'Cultivar does not match the sample.')
      if (replay) {
        const { _cultivar_checked: _, _operator_user_id: _op, ...out } = replay
        return structuredClone(out)
      }
      if (sample.archived_at) fail(409, 'sample_archived', 'Sample is archived.')
      // No devices are registered on the server yet (device registration is backend issue #17).
      if (input.device_id) fail(422, 'missing_dependency', 'A referenced record was not found.', { field: 'device_id' })
      const s: CaptureSession = {
        session_id: input.session_id,
        sample_id: input.sample_id,
        device_id: input.device_id ?? null,
        capture_source: input.capture_source,
        started_at: new Date(input.started_at).toISOString(),
        notes: input.notes ?? null,
        created_by_user_id: me.id,
        created_by_device_id: null,
        created_at: now(),
      }
      sessions.push(s)
      return structuredClone(s)
    },
  }
})()
