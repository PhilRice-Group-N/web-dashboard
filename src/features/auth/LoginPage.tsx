import { useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AUTH_MODE, AuthProviderError, getProvider, homeFor, resolveSession, startAuth, useSession } from '@/auth'
import { getMockScenario, MOCK_SCENARIOS, setMockScenario, type MockScenario } from '@/auth/mockProvider'
import { KernelGlyph } from '@/components/KernelGlyph'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/primitives'
import { isSafeRedirect } from '@/lib/utils'
import { AuthAside, AuthLayout, AuthSwitch, AuthTitle, Field, GoogleButton, inputClass, Notice, OrDivider, PasswordInput, stayPut, Terms } from './AuthLayout'

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})
type Values = z.infer<typeof schema>

/** The glyph beside each one fills to a sample kernel's R_chalk: clear, at the cut-off, chalky. */
const HIGHLIGHTS = [
  ['Chalkiness first', 'Every kernel gets a chalky ratio, R_chalk; each sample reports its chalky % and mean R_chalk.', 0.2],
  ['Estimated PNS grade', 'Chalky, broken, discolored and red kernels against PNS/BAFS 290:2025.', 0.5],
  ['Edge-first', 'Captures run on the Raspberry Pi rig and sync here when online.', 0.8],
] as const

export default function LoginPage() {
  const navigate = useNavigate()
  const { redirect } = useSearch({ from: '/_auth/login' })
  const notice = useSession((s) => (s.state.status === 'signed_out' ? s.state.notice : null))
  const [error, setError] = useState<string | null>(null)
  const [scenario, setScenario] = useState<MockScenario>(() => (AUTH_MODE === 'mock' ? getMockScenario() : 'operator'))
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
      // Client-side navigation (not a full reload) so the sign-in transition plays (styles.css).
      if (state.status === 'active') {
        const viewTransition = { types: ['sign-in'] }
        if (isSafeRedirect(redirect)) navigate({ href: redirect, viewTransition })
        else navigate({ to: homeFor(state.user.role), viewTransition })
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
    <AuthLayout
      tabs
      aside={
        <AuthAside title="Welcome back." body="Sign in to review chalkiness results, scans and estimated PNS grades from your GrainVision rig.">
          <ul className="space-y-4">
            {HIGHLIGHTS.map(([t, b, r]) => (
              <li key={t} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-3">
                <KernelGlyph r={r} className="mt-1.5 text-gold" />
                <span className="font-serif text-lg text-gold">{t}</span>
                <span className="col-start-2 mt-0.5 text-xs leading-relaxed text-forest-fg/75">{b}</span>
              </li>
            ))}
          </ul>
        </AuthAside>
      }
      corner={
        AUTH_MODE === 'mock' && (
          <details className="w-full max-w-md rounded-xl border border-dashed border-border bg-surface text-[11px] text-fg-muted shadow-[0_10px_30px_rgba(30,51,38,0.12)] sm:fixed sm:right-4 sm:bottom-4 sm:z-30 sm:m-0 sm:max-w-72">
            <summary className="flex min-h-11 cursor-pointer items-center px-3 text-xs font-semibold text-fg">MOCK MODE</summary>
            <div className="px-3 pb-3">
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
                className="mt-1.5 h-11 w-full rounded-sm border border-border bg-surface px-2 text-xs text-fg"
              >
                {Object.entries(MOCK_SCENARIOS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </details>
        )
      }
    >
      <AuthTitle sub="Review chalkiness results from your GrainVision rig.">Sign in</AuthTitle>
      <form onSubmit={handleSubmit((v) => finish(v.email, v.password))} className="mt-4 space-y-2.5" noValidate>
        <Field id="email" label="Email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" className={inputClass} aria-invalid={!!errors.email} aria-describedby="email-error" {...register('email')} />
        </Field>
        <Field
          id="password"
          label="Password"
          error={errors.password?.message}
          aside={
            <a href="#" onClick={stayPut} className="inline-flex min-h-6 items-center text-xs text-fg-muted underline-offset-2 hover:text-fg hover:underline">
              Forgot password?
            </a>
          }
        >
          <PasswordInput id="password" autoComplete="current-password" aria-invalid={!!errors.password} aria-describedby="password-error" {...register('password')} />
        </Field>
        {notice === 'expired' && <Notice tone="info">Your session expired. Please sign in again.</Notice>}
        {error && <Notice>{error}</Notice>}
        <Button type="submit" className="h-11 w-full justify-center sm:h-9" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <OrDivider />
      <GoogleButton onClick={google} />
      <Terms />
      <p className="mt-3 text-xs">
        Need an account?{' '}
        <AuthSwitch to="/register" className="font-medium text-primary underline-offset-2 hover:underline">
          Sign up
        </AuthSwitch>
      </p>
    </AuthLayout>
  )
}
