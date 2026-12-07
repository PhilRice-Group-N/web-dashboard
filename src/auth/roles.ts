import type { Role } from './types'

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Admin',
  researcher: 'Researcher',
  operator: 'Operator',
  evaluator: 'Evaluator',
}

/**
 * Which roles may open each dashboard page. Mirrors the api-server role matrix
 * (documentation-and-architecture `authentication-and-authorization.md` §6.2):
 * evaluators are blinded, so they never see results, devices or analytics.
 */
export const PAGE_ACCESS = {
  '/results': ['admin', 'researcher', 'operator'],
  '/scans': ['admin', 'researcher', 'operator'],
  '/devices': ['admin', 'researcher', 'operator'],
  '/analytics': ['admin', 'researcher', 'operator'],
  '/test-grading': ['admin', 'researcher', 'operator'],
  '/suggestions': ['admin', 'researcher', 'operator'],
  '/tasks': ['evaluator'],
  '/profile': ['admin', 'researcher', 'operator', 'evaluator'],
  // User management and sign-up approval (api-server /v1/users, /v1/pending-accounts are admin only).
  '/users': ['admin'],
} as const satisfies Record<string, readonly Role[]>

export type GuardedPage = keyof typeof PAGE_ACCESS

export const canAccess = (role: Role, page: GuardedPage) => (PAGE_ACCESS[page] as readonly Role[]).includes(role)

/** Where a role lands after signing in. */
export const homeFor = (role: Role) => (role === 'evaluator' ? '/tasks' : '/results')
