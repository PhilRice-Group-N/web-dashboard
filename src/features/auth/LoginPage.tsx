import { useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Mail } from 'lucide-react'
import { AUTH_MODE, AuthProviderError, getProvider, homeFor, resolveSession, startAuth, useSession } from '@/auth'
import { getMockScenario, MOCK_SCENARIOS, setMockScenario, type MockScenario } from '@/auth/mockProvider'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/primitives'
import { isSafeRedirect } from '@/lib/utils'
import { AuthLayout, GoogleButton, IconInput, OrDivider, PasswordInput, Terms } from './AuthLayout'

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})
type Values = z.infer<typeof schema>

export default function LoginPage() {
  const navigate = useNavigate()
  const { redirect } = useSearch({ from: '/login' })
  const notice = useSession((s) => (s.state.status === 'signed_out' ? s.state.notice : null))
  const [error, setError] = useState<string | null>(null)
  const [scenario, setScenario] = useState<MockScenario>(() => (AUTH_MODE === 'mock' ? getMockScenario() : 'admin'))
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) })

  const finish = async (email: string, password: string) => {
    try {
      setError(null)
      await startAuth()
      await getProvider().signInWithPassword(email, password)
      const state = await resolveSession()
      // Client-side navigation (not a full reload) so the view transition plays.
      if (state.status === 'active') {
        if (isSafeRedirect(redirect)) navigate({ href: redirect })
        else navigate({ to: homeFor(state.user.role) })
      } else if (state.status !== 'signed_out') navigate({ to: '/account' })
      else setError('Sign-in did not complete. Please try again.')
    } catch (e) {
      setError(e instanceof AuthProviderError ? e.message : 'Sign-in failed. Please try again.')
    }
  }

  const google = async () => {
    try {
      setError(null)
      await startAuth()
      const back = `${location.origin}/auth/callback${redirect ? `?redirect=${encodeURIComponent(redirect)}` : ''}`
      await getProvider().signInWithGoogle(back)
    } catch (e) {
      setError(e instanceof AuthProviderError ? e.message : 'Google sign-in failed. Please try again.')
    }
  }

  return (
    <AuthLayout title="Welcome back" body="Review today’s scans, check your devices and follow chalkiness trends across regions.">
      <h1 className="text-3xl font-bold tracking-wide uppercase">Sign in</h1>
      <p className="mt-1.5 text-sm text-fg-muted">Use your GrainVision account to continue.</p>
      {notice === 'expired' && (
        <p className="mt-4 rounded-md bg-gold/15 px-3 py-2 text-xs" role="status">
          Your session expired. Please sign in again.
        </p>
      )}
      <div className="mt-5">
        <GoogleButton onClick={google} />
      </div>
      <OrDivider />
      <form onSubmit={handleSubmit((v) => finish(v.email, v.password))} className="space-y-4" noValidate>
        <div>
          <IconInput icon={Mail} type="email" autoComplete="email" placeholder="Email" aria-label="Email" {...register('email')} />
          <FieldError>{errors.email?.message}</FieldError>
        </div>
        <div>
          <PasswordInput autoComplete="current-password" placeholder="Password" aria-label="Password" {...register('password')} />
          <FieldError>{errors.password?.message}</FieldError>
        </div>
        <div className="text-right">
          <a href="#" className="text-xs text-fg-muted underline">
            Forgot password?
          </a>
        </div>
        {error && <p className="rounded-md bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}
        <Button type="submit" className="h-11 rounded-full px-9 font-bold tracking-wider uppercase" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <Terms />
      <p className="mt-4 text-center text-sm">
        Need an account?{' '}
        <Link to="/register" className="font-medium underline">
          Sign up
        </Link>
      </p>
      {AUTH_MODE === 'mock' && (
        <div className="mt-4 rounded-md bg-muted px-3 py-2 text-[11px] text-fg-muted">
          <label htmlFor="mock-scenario" className="font-semibold text-fg">
            Demo account (no Supabase configured)
          </label>
          <p className="mt-0.5">Any email + any 8-character password. Pick what the server answers:</p>
          <select
            id="mock-scenario"
            value={scenario}
            onChange={(e) => {
              const v = e.target.value as MockScenario
              setScenario(v)
              setMockScenario(v)
            }}
            className="mt-1.5 h-8 w-full rounded-md border border-border bg-surface px-2 text-xs text-fg"
          >
            {Object.entries(MOCK_SCENARIOS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
      )}
    </AuthLayout>
  )
}
