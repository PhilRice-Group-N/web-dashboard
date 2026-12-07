/**
 * Admin user management: api-server M1 identity routes (contract m1-identity/0.3.0-proposed).
 *   GET   /v1/users                  list (cursor paging, role / is_active filters)
 *   POST  /v1/users                  approve a pending sign-up (Package L link)
 *   PATCH /v1/users/{id}             rename, change role, deactivate / reactivate (needs expected_version)
 *   GET   /v1/pending-accounts       confirmed sign-ups with no GrainVision account yet
 * All admin only. Shapes are kept in the wire format (snake_case) so they match the fixtures one-to-one.
 *
 * With `USE_MOCKS` the same rules run against an in-memory store seeded from the contract fixtures, so the
 * page behaves like the real server (version conflicts, last admin, already linked, email mismatch).
 */
import { sleep } from '@/lib/utils'
import { useSession } from '@/auth/session'
import { setMockDisplayName } from '@/auth/mockProvider'
import type { Role } from '@/auth/types'
import { ApiError, USE_MOCKS, request } from './http'
import usersPage1 from '@/auth/__fixtures__/m1-identity/fixtures/users-list-200-admin.json'
import usersPage2 from '@/auth/__fixtures__/m1-identity/fixtures/users-list-200-last-page.json'
import userGet from '@/auth/__fixtures__/m1-identity/fixtures/users-get-200-admin.json'
import pendingPage from '@/auth/__fixtures__/m1-identity/fixtures/pending-accounts-200-admin.json'
import errVersion from '@/auth/__fixtures__/m1-identity/fixtures/users-patch-409-version-conflict.json'
import errLastAdmin from '@/auth/__fixtures__/m1-identity/fixtures/users-patch-409-last-admin.json'
import errExists from '@/auth/__fixtures__/m1-identity/fixtures/users-create-L-409-already-exists.json'
import errVerify from '@/auth/__fixtures__/m1-identity/fixtures/users-create-L-422-verification-failed.json'
import errNotFound from '@/auth/__fixtures__/m1-identity/fixtures/users-get-404-admin.json'

export interface UserRecord {
  id: string
  display_name: string
  role: Role
  is_active: boolean
  created_at: string
  updated_at: string
  created_by_user_id: string | null
  deactivated_at: string | null
  /** Optimistic-concurrency version; send it back as `expected_version` on PATCH. */
  version: number
}

export interface PendingAccount {
  auth_user_id: string
  email: string
  /** Sign-in method, e.g. `email` or `google`. */
  provider: string
  created_at: string
}

export interface Page<T> {
  items: T[]
  /** Opaque cursor for the next page, or null on the last page. */
  next_after: string | null
}

export interface UserFilters {
  role?: Role
  is_active?: boolean
}

export interface ApproveInput {
  auth_user_id: string
  expected_email: string
  display_name: string
  role: Role
}

export interface UserPatch {
  expected_version: number
  display_name?: string
  role?: Role
  is_active?: boolean
}

const qs = (o: Record<string, string | number | boolean | undefined | null>) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v))
  const s = p.toString()
  return s ? `?${s}` : ''
}

// ---------- Public API ----------

/** `limit` omitted = server default (100 users, 50 pending accounts). */
export function listUsers(f: UserFilters = {}, after?: string | null, limit?: number): Promise<Page<UserRecord>> {
  if (USE_MOCKS) return mock.listUsers(f, after, limit ?? 100)
  return request(`/v1/users${qs({ role: f.role, is_active: f.is_active, after, limit })}`)
}

export function listPendingAccounts(after?: string | null, limit?: number): Promise<Page<PendingAccount>> {
  if (USE_MOCKS) return mock.listPending(after, limit ?? 50)
  return request(`/v1/pending-accounts${qs({ after, limit })}`)
}

/** Approve a pending sign-up: links the provider identity to a new GrainVision user with a role. */
export async function approveAccount(input: ApproveInput): Promise<UserRecord> {
  if (USE_MOCKS) return mock.approve(input)
  const res = await request<{ user: UserRecord }>('/v1/users', { method: 'POST', json: input })
  return res.user
}

export function updateUser(id: string, patch: UserPatch): Promise<UserRecord> {
  if (USE_MOCKS) return mock.update(id, patch)
  return request(`/v1/users/${encodeURIComponent(id)}`, { method: 'PATCH', json: patch })
}

/** Plain-language message for user-management errors (falls back to the server's own message). */
export function userErrorMessage(e: unknown): string {
  if (!(e instanceof ApiError)) return e instanceof Error ? e.message : 'Something went wrong. Try again.'
  switch (e.code) {
    case 'version_conflict':
      return 'Someone else changed this user just now. The list has been refreshed — check it and try again.'
    case 'last_admin':
      return 'At least one active admin must remain. Make someone else an admin first.'
    case 'account_already_exists':
      return 'This person already has a GrainVision account. The lists have been refreshed.'
    case 'identity_verification_failed':
      return 'Their sign-in could not be verified (the email no longer matches). Ask them to sign in again, then retry.'
    case 'auth_provider_unavailable':
      return 'The sign-in service is temporarily unavailable. Try again in a moment.'
    case 'forbidden':
      return 'Only admins can manage users.'
    case 'not_found':
      return 'This user no longer exists. The list has been refreshed.'
    case 'validation_error':
      return 'Check the name and role, then try again.'
    default:
      return e.status === 0 ? 'Can’t reach the GrainVision server. Check your connection and try again.' : e.message
  }
}

// ---------- Mock (development) ----------

type ErrFixture = { response: { status: number; body: { error: string; message: string; request_id: string; details?: Record<string, unknown> } } }
const fail = (f: unknown, details?: Record<string, unknown>): never => {
  const { status, body } = (f as ErrFixture).response
  throw new ApiError(body.message, status, body.error, body.request_id, details ?? body.details ?? {})
}
const latency = () => sleep(150 + Math.random() * 200)
const now = () => new Date().toISOString()
const encode = (i: number) => btoa(`mock|${i}`)
const decode = (c?: string | null) => (c ? Number(atob(c).split('|')[1]) || 0 : 0)

function page<T>(rows: T[], after: string | null | undefined, limit: number): Page<T> {
  const start = decode(after)
  const items = rows.slice(start, start + limit)
  return { items: structuredClone(items), next_after: start + limit < rows.length ? encode(start + limit) : null }
}

const ADMIN_A = usersPage1.response.body.items[0]!.id

function seedUsers(): UserRecord[] {
  const fromFixtures = [...usersPage1.response.body.items, userGet.response.body, ...usersPage2.response.body.items] as UserRecord[]
  const extra: [string, Role, boolean][] = [
    ['Operator Muñoz Lab', 'operator', true],
    ['Operator Isabela Station', 'operator', true],
    ['Researcher Chalkiness', 'researcher', true],
    ['Evaluator Panel 2', 'evaluator', true],
    ['Former Operator', 'operator', false],
  ]
  return [
    ...fromFixtures,
    ...extra.map(([name, role, active], i) => ({
      id: `0d000000-0000-4000-8000-00000000000${i}`,
      display_name: name,
      role,
      is_active: active,
      created_at: `2026-12-0${2 + i}T08:00:00.000000Z`,
      updated_at: `2026-12-0${2 + i}T08:00:00.000000Z`,
      created_by_user_id: ADMIN_A,
      deactivated_at: active ? null : '2026-12-06T08:00:00.000000Z',
      version: 1,
    })),
  ]
}

function seedPending(): PendingAccount[] {
  return [
    ...(pendingPage.response.body.items as PendingAccount[]),
    { auth_user_id: 'a7b8c9d0-e1f2-4a3b-8c4d-5e6f7a8b9c0d', email: 'new.researcher@example.invalid', provider: 'email', created_at: '2026-12-06T10:15:00.000000Z' },
  ]
}

/**
 * Puts the signed-in demo account in the list so the "you" rules can be tried. The name is seeded once per
 * sign-in (so a rename on this page sticks); the role always follows the demo account type signed in with.
 */
let seededFor: string | null = null
function syncSelf(rows: UserRecord[]) {
  const s = useSession.getState().state
  if (s.status !== 'active') return
  const me = rows.find((u) => u.id === s.user.id)
  if (!me) return
  me.role = s.user.role
  const key = `${s.user.id}|${s.user.email}`
  if (seededFor !== key) {
    seededFor = key
    me.display_name = s.user.displayName
  }
}

export const mock = (() => {
  let users = seedUsers()
  let pending = seedPending()
  const find = (id: string) => users.find((u) => u.id === id) ?? fail(errNotFound)
  const activeAdmins = () => users.filter((u) => u.role === 'admin' && u.is_active).length

  return {
    reset() {
      seededFor = null
      users = seedUsers()
      pending = seedPending()
    },
    async listUsers(f: UserFilters, after: string | null | undefined, limit: number) {
      await latency()
      syncSelf(users)
      const rows = users.filter((u) => (f.role ? u.role === f.role : true) && (f.is_active === undefined ? true : u.is_active === f.is_active))
      return page(rows, after, limit)
    },
    async listPending(after: string | null | undefined, limit: number) {
      await latency()
      return page(pending, after, limit)
    },
    async approve(input: ApproveInput) {
      await latency()
      const p = pending.find((x) => x.auth_user_id === input.auth_user_id)
      if (!p) fail(errExists)
      if (p!.email.toLowerCase() !== input.expected_email.toLowerCase()) fail(errVerify)
      const t = now()
      const created: UserRecord = {
        id: crypto.randomUUID(),
        display_name: input.display_name.trim(),
        role: input.role,
        is_active: true,
        created_at: t,
        updated_at: t,
        created_by_user_id: useSession.getState().state.status === 'active' ? (useSession.getState().state as { user: { id: string } }).user.id : ADMIN_A,
        deactivated_at: null,
        version: 1,
      }
      pending = pending.filter((x) => x !== p)
      users = [...users, created]
      return structuredClone(created)
    },
    async update(id: string, patch: UserPatch) {
      await latency()
      const u = find(id)
      if (u.version !== patch.expected_version) fail(errVersion, { expected_version: patch.expected_version, current_version: u.version })
      const losesAdmin = u.role === 'admin' && u.is_active && ((patch.role && patch.role !== 'admin') || patch.is_active === false)
      if (losesAdmin && activeAdmins() <= 1) fail(errLastAdmin)
      if (patch.display_name !== undefined) {
        u.display_name = patch.display_name.trim()
        const s = useSession.getState().state
        if (s.status === 'active' && s.user.id === u.id) setMockDisplayName(s.user.email, u.display_name)
      }
      if (patch.role !== undefined) u.role = patch.role
      if (patch.is_active !== undefined) {
        u.deactivated_at = patch.is_active ? null : now()
        u.is_active = patch.is_active
      }
      u.updated_at = now()
      u.version += 1
      return structuredClone(u)
    },
  }
})()
