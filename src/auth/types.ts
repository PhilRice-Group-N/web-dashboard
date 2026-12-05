/** Application roles (api-server `gv.users.role`). Assigned by an admin, never chosen by the user. */
export const ROLES = ['admin', 'researcher', 'operator', 'evaluator'] as const
export type Role = (typeof ROLES)[number]

/** `GET /v1/auth/me` response (contract m1-identity, ADR-007 ADR7-7). */
export interface Me {
  id: string
  display_name: string
  role: Role
  is_active: boolean
}

/** The signed-in person as the dashboard uses them. Email comes from the auth provider session, not from `Me`. */
export interface CurrentUser {
  id: string
  displayName: string
  email: string
  role: Role
}

/** Why the user is on the login page, shown as a banner. */
export type AuthNotice = 'expired' | 'signed_out' | null

export type SessionState =
  | { status: 'loading' }
  | { status: 'signed_out'; notice: AuthNotice }
  | { status: 'active'; user: CurrentUser }
  /** Valid login, but no GrainVision account yet (`403 account_not_provisioned`): awaiting admin approval. */
  | { status: 'pending'; email: string }
  /** `403 account_inactive`. */
  | { status: 'inactive'; email: string }
  /** Server, database or key service unreachable (`503`, network). */
  | { status: 'unavailable'; email: string; message: string }
