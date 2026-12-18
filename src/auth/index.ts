import { createMockProvider } from './mockProvider'
import { configureAuth, resolveSession, sessionReady } from './session'
import { createSupabaseProvider } from './supabaseProvider'

export * from './types'
export * from './roles'
export { AuthProviderError } from './provider'
export { getProvider, resolveSession, sessionReady, signOut, useCurrentUser, useSession } from './session'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** Real Supabase auth by default; mock only in dev when explicitly opted in. */
export const AUTH_MODE: 'supabase' | 'mock' =
  import.meta.env.DEV && import.meta.env.VITE_AUTH_MODE === 'mock' ? 'mock' : 'supabase'

let started: Promise<void> | null = null

/** Configures the provider and runs the first session check. Safe to call repeatedly. */
export function startAuth() {
  started ??= (async () => {
    if (AUTH_MODE === 'supabase') {
      if (!url || !key) {
        throw new Error('Supabase auth is not configured (missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY).')
      }
      configureAuth(await createSupabaseProvider(url, key))
    } else {
      configureAuth(createMockProvider())
    }
    await resolveSession()
  })().catch((e: unknown) => {
    // e.g. the Supabase chunk failed to load on a bad connection: let the next navigation try again
    started = null
    throw e
  })
  return started
}

/** For route guards: waits for the provider and the first check, then returns the current state. */
export async function ensureSession() {
  await startAuth()
  return sessionReady()
}
