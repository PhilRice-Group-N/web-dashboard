import { ApiError } from '@/api/http'
import { AuthProviderError, type AuthProvider } from './provider'
import type { Me, Role } from './types'
import meActive from './__fixtures__/m1-identity/fixtures/auth-me-200-active.json'
import meEvaluator from './__fixtures__/m1-identity/fixtures/auth-me-200-evaluator.json'
import meNotProvisioned from './__fixtures__/m1-identity/fixtures/auth-me-403-not-provisioned.json'
import meInactive from './__fixtures__/m1-identity/fixtures/auth-me-403-inactive.json'
import meExpired from './__fixtures__/m1-identity/fixtures/auth-me-401-expired.json'
import meKeysUnavailable from './__fixtures__/m1-identity/fixtures/auth-me-503-keys-unavailable.json'

/**
 * Mock sign-in used when no Supabase project is configured. `/v1/auth/me` answers come straight from the
 * api-server contract fixtures, so every screen is built against the real response shapes.
 * Pick the account type on the login page (development only).
 */
export const MOCK_SCENARIOS = {
  admin: 'Admin',
  researcher: 'Researcher',
  operator: 'Operator',
  evaluator: 'Evaluator',
  pending: 'Awaiting approval',
  inactive: 'Deactivated account',
  expired: 'Session expired',
  unavailable: 'Server unavailable',
} as const
export type MockScenario = keyof typeof MOCK_SCENARIOS

const SESSION_KEY = 'gv-mock-session'
const SCENARIO_KEY = 'gv-mock-scenario'

type MockSession = { email: string; scenario: MockScenario }
type Fixture = { response: { status: number; body: unknown } }

const read = (): MockSession | null => {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as MockSession | null
  } catch {
    return null
  }
}

export const getMockScenario = (): MockScenario => (localStorage.getItem(SCENARIO_KEY) as MockScenario | null) ?? 'admin'
export const setMockScenario = (s: MockScenario) => localStorage.setItem(SCENARIO_KEY, s)

/**
 * Demo stand-in for the display name stored in gv.users. Kept by email under its own key (not in the
 * session), so a rename survives sign-out and sign-in like it does on the real server.
 */
const NAMES_KEY = 'gv-mock-display-names'
const readNames = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(NAMES_KEY) ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}
export function setMockDisplayName(email: string, name: string) {
  localStorage.setItem(NAMES_KEY, JSON.stringify({ ...readNames(), [email.toLowerCase()]: name }))
}
const displayNameFor = (email: string) => readNames()[email.toLowerCase()] ?? nameFromEmail(email)

const nameFromEmail = (email: string) =>
  (email.split('@')[0] ?? 'user')
    .split(/[._-]+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(' ') || 'Demo User'

function fail(f: Fixture): never {
  const b = f.response.body as { error: string; message: string; request_id: string; details?: Record<string, unknown> }
  throw new ApiError(b.message, f.response.status, b.error, b.request_id, b.details ?? {})
}

export function createMockProvider(): AuthProvider & { confirmEmail(email: string): void } {
  const devBearer = (import.meta.env.VITE_DEV_BEARER_TOKEN as string | undefined)?.trim() || null
  if (devBearer && !read()) {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ email: 'operator@grainvision.local', scenario: 'admin' }))
  }
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((cb) => cb())
  const write = (s: MockSession | null) => {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s))
    else localStorage.removeItem(SESSION_KEY)
    emit()
  }
  addEventListener('storage', (e) => e.key === SESSION_KEY && emit())

  const base: AuthProvider & { confirmEmail(email: string): void } = {
    kind: 'mock',
    async signInWithPassword(email, password) {
      await new Promise((r) => setTimeout(r, 300))
      if (password.length < 8) throw new AuthProviderError('Invalid email or password.', 'invalid_credentials')
      write({ email, scenario: getMockScenario() })
    },
    async signUp() {
      await new Promise((r) => setTimeout(r, 300))
      // Hosted Supabase will require email confirmation (ADR-007 ADR7-5).
      return { needsEmailConfirmation: true }
    },
    /** Development helper standing in for the confirmation link: the new account is unapproved. */
    confirmEmail(email) {
      write({ email, scenario: 'pending' })
    },
    async signInWithGoogle(redirectTo) {
      write({ email: 'google.user@example.com', scenario: getMockScenario() })
      location.assign(redirectTo)
    },
    async signOut() {
      write(null)
    },
    async getAccessToken() {
      const s = read()
      if (!s) return null
      return devBearer ?? `mock-token:${s.scenario}`
    },
    async refresh() {
      const s = read()
      if (!s || s.scenario === 'expired') return null
      return devBearer ?? `mock-token:${s.scenario}`
    },
    async getEmail() {
      return read()?.email ?? null
    },
    onChange(cb) {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
  }
  if (!devBearer) {
    base.mockMe = async (): Promise<Me> => {
      await new Promise((r) => setTimeout(r, 200))
      const s = read()
      if (!s) fail(meExpired as Fixture)
      switch (s.scenario) {
        case 'pending':
          return fail(meNotProvisioned as Fixture)
        case 'inactive':
          return fail(meInactive as Fixture)
        case 'expired':
          return fail(meExpired as Fixture)
        case 'unavailable':
          return fail(meKeysUnavailable as Fixture)
        case 'evaluator':
          return { ...(meEvaluator.response.body as Me), display_name: displayNameFor(s.email) }
        default:
          return { ...(meActive.response.body as Me), role: s.scenario as Role, display_name: displayNameFor(s.email) }
      }
    }
  }
  return base
}
