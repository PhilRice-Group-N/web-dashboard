import type { Me } from './types'

/**
 * Sign-in provider. Supabase Auth in real use; a mock that replays the m1-identity contract fixtures
 * when no Supabase project is configured. The dashboard never decides roles itself: after any sign-in
 * it asks the api-server `GET /v1/auth/me`.
 */
export interface AuthProvider {
  readonly kind: 'supabase' | 'mock'
  signInWithPassword(email: string, password: string): Promise<void>
  /** Returns whether the user must confirm their email before a session exists. */
  signUp(input: { email: string; password: string; displayName: string }): Promise<{ needsEmailConfirmation: boolean }>
  /** Redirects the browser to Google; control comes back on `/auth/callback`. */
  signInWithGoogle(redirectTo: string): Promise<void>
  signOut(): Promise<void>
  /** Current access token, or null when signed out. */
  getAccessToken(): Promise<string | null>
  /** Forces a token refresh. Returns the new token, or null if the session can't be refreshed. */
  refresh(): Promise<string | null>
  getEmail(): Promise<string | null>
  /** Called when the provider's session changes (sign-in, sign-out, token refresh in another tab). */
  onChange(cb: () => void): () => void
  /** Mock only: answers `/v1/auth/me` from the fixtures instead of the network. */
  mockMe?(): Promise<Me>
}

export class AuthProviderError extends Error {
  constructor(
    message: string,
    public code: 'invalid_credentials' | 'email_not_confirmed' | 'already_registered' | 'weak_password' | 'rate_limited' | 'network' | 'unknown',
  ) {
    super(message)
    this.name = 'AuthProviderError'
  }
}
