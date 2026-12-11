import { afterEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('location', { origin: 'http://localhost' })
afterEach(() => vi.resetModules())

async function provider(signUp: () => Promise<unknown>) {
  vi.doMock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { signUp } }) }))
  const { createSupabaseProvider } = await import('./supabaseProvider')
  return createSupabaseProvider('http://x', 'k')
}
const input = { email: 'a@b.co', password: 'pw', displayName: 'A B' }

describe('supabase signUp', () => {
  it.each(['user_already_exists', 'email_exists'])('treats %s like a new address', async (code) => {
    const p = await provider(async () => ({ data: {}, error: { code, status: 422, message: 'taken' } }))
    await expect(p.signUp(input)).resolves.toEqual({ needsEmailConfirmation: true })
  })
  it('still surfaces other errors', async () => {
    const p = await provider(async () => ({ data: {}, error: { code: 'weak_password', status: 422, message: 'weak' } }))
    await expect(p.signUp(input)).rejects.toMatchObject({ code: 'weak_password' })
  })
})
