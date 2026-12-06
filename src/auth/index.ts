import { createMockProvider } from './mockProvider'
import { configureAuth, resolveSession, sessionReady } from './session'
import { createSupabaseProvider } from './supabaseProvider'

export * from './types'
export * from './roles'
export { AuthProviderError } from './provider'
export { getProvider, resolveSession, sessionReady, signOut, useCurrentUser, useSession } from './session'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** Supabase when a project is configured, otherwise the fixture-backed mock. */
export const AUTH_MODE: 'supabase' | 'mock' = url && key ? 'supabase' : 'mock'

let started: Promise<void> | null = null

/** Configures the provider and runs the first session check. Safe to call repeatedly. */
export function startAuth() {
  started ??= (async () => {
    configureAuth(AUTH_MODE === 'supabase' ? await createSupabaseProvider(url!, key!) : createMockProvider())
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
