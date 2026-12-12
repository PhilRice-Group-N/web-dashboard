import type { AuthError, SupabaseClient } from '@supabase/supabase-js'
import { AuthProviderError, type AuthProvider } from './provider'

/**
 * Supabase Auth (email/password + Google). Loaded only when VITE_SUPABASE_URL and
 * VITE_SUPABASE_PUBLISHABLE_KEY are set, so mock builds don't ship the library.
 * The publishable (or legacy anon) key is designed to be public; never put the secret key here.
 */
export async function createSupabaseProvider(url: string, key: string): Promise<AuthProvider> {
  const { createClient } = await import('@supabase/supabase-js')
  const sb: SupabaseClient = createClient(url, key, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  })

  const toError = (e: AuthError): AuthProviderError => {
    const code = (e as AuthError & { code?: string }).code
    if (code === 'invalid_credentials') return new AuthProviderError('Invalid email or password.', 'invalid_credentials')
    if (code === 'email_not_confirmed') return new AuthProviderError('Confirm your email first — check your inbox for the link.', 'email_not_confirmed')
    if (code === 'weak_password') return new AuthProviderError(e.message, 'weak_password')
    if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || e.status === 429)
      return new AuthProviderError('Too many attempts. Wait a minute and try again.', 'rate_limited')
    if (e.status === 0 || e.name === 'AuthRetryableFetchError') return new AuthProviderError('Cannot reach the sign-in service. Check your connection.', 'network')
    return new AuthProviderError(e.message || 'Sign-in failed.', 'unknown')
  }

  return {
    kind: 'supabase',
    async signInWithPassword(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password })
      if (error) throw toError(error)
    },
    async signUp({ email, password, displayName }) {
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        // Shown to the admin who approves the account; the backend never takes roles from metadata.
        options: { data: { display_name: displayName }, emailRedirectTo: `${location.origin}/auth/callback` },
      })
      // Same outcome as a new address, so sign-up can't reveal which emails are registered.
      if (error && ['user_already_exists', 'email_exists'].includes((error as AuthError & { code?: string }).code ?? '')) return { needsEmailConfirmation: true }
      if (error) throw toError(error)
      return { needsEmailConfirmation: !data.session }
    },
    async signInWithGoogle(redirectTo) {
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })
      if (error) throw toError(error)
    },
    async signOut() {
      await sb.auth.signOut()
    },
    async getAccessToken() {
      const { data } = await sb.auth.getSession()
      return data.session?.access_token ?? null
    },
    async refresh() {
      const { data, error } = await sb.auth.refreshSession()
      return error ? null : (data.session?.access_token ?? null)
    },
    async getEmail() {
      const { data } = await sb.auth.getSession()
      return data.session?.user.email ?? null
    },
    onChange(cb) {
      const { data } = sb.auth.onAuthStateChange((event) => {
        // Token refreshes don't change who is signed in; only re-check on sign-in/out and user changes.
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') setTimeout(cb, 0)
      })
      return () => data.subscription.unsubscribe()
    },
  }
}
