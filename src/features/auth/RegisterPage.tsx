import { useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate } from '@tanstack/react-router'
import { Check, Mail, MailCheck, User } from 'lucide-react'
import { z } from 'zod'
import { AUTH_MODE, AuthProviderError, getProvider, resolveSession, startAuth } from '@/auth'
import type { createMockProvider } from '@/auth/mockProvider'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import { AuthLayout, GoogleButton, IconInput, OrDivider, PasswordInput, Terms } from './AuthLayout'

type Step = 1 | 2 | 3
const HEADLINES = [
  ['Join GrainVision', 'Consistent, kernel-by-kernel chalkiness results from your rice samples.'],
  ['Nice to meet you', 'Your name helps your administrator recognise you when approving your account.'],
  ['Almost done', 'Set a password and your sign-up goes to an administrator for approval.'],
] as const
const STEPS = ['Account', 'Profile', 'Password'] as const

export function passwordStrength(pw: string) {
  let score = 0
  if (pw.length >= 8) score++
  if (pw.length >= 12) score++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++
  return { score, label: ['Too short', 'Weak password', 'Fair password', 'Good password', 'Strong password'][score]! }
}

export default function RegisterPage() {
  const navigate = useNavigate()
  const [step, setStepRaw] = useState<Step>(1)
  const [back, setBack] = useState(false)
  // Animate wizard steps with the same view transition as page navigations (card morphs to its new height).
  // Browsers without the API get a keyed slide-in instead.
  const setStep = (n: Step) => {
    const update = () => {
      setBack(n < step)
      setStepRaw(n)
    }
    if (typeof document.startViewTransition === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(() => flushSync(update))
    } else update()
  }
  const fallbackAnim = typeof document.startViewTransition === 'function' ? '' : back ? 'anim-step-back' : 'anim-step'
  const [email, setEmail] = useState('')
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [pw, setPw] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  /** Sign-up accepted; the user must confirm their email before a session exists. */
  const [sent, setSent] = useState(false)
  const strength = passwordStrength(pw)

  const next1 = () => {
    const r = z.string().email().safeParse(email)
    if (!r.success) return setErrors({ email: 'Enter a valid email address' })
    setErrors({})
    setStep(2)
  }
  const next2 = () => {
    const e: Record<string, string> = {}
    if (!first.trim()) e.first = 'Required'
    if (!last.trim()) e.last = 'Required'
    setErrors(e)
    if (!Object.keys(e).length) setStep(3)
  }
  const submit = async () => {
    if (strength.score < 2) return setErrors({ pw: 'Use at least 8 characters with a mix of letters, numbers and symbols.' })
    setBusy(true)
    setErrors({})
    try {
      await startAuth()
      const { needsEmailConfirmation } = await getProvider().signUp({ email, password: pw, displayName: `${first.trim()} ${last.trim()}` })
      if (needsEmailConfirmation) {
        setSent(true)
      } else {
        // New accounts have no role until an admin approves them, so this lands on "Awaiting approval".
        await resolveSession()
        navigate({ to: '/account' })
      }
    } catch (e) {
      setErrors({ form: e instanceof AuthProviderError ? e.message : 'Could not create your account. Please try again.' })
    } finally {
      setBusy(false)
    }
  }

  const google = async () => {
    try {
      await startAuth()
      await getProvider().signInWithGoogle(`${location.origin}/auth/callback`)
    } catch (e) {
      setErrors({ email: e instanceof AuthProviderError ? e.message : 'Google sign-up failed. Please try again.' })
    }
  }

  /** Development only: stands in for clicking the confirmation link in the email. */
  const simulateConfirm = async () => {
    ;(getProvider() as ReturnType<typeof createMockProvider>).confirmEmail(email)
    await resolveSession()
    navigate({ to: '/account' })
  }

  if (sent) {
    return (
      <AuthLayout title="Almost there" body="After you confirm your email, an administrator approves your account and assigns your role.">
        <div role="status">
          <span className="flex size-10 items-center justify-center rounded-full bg-muted text-fg-muted">
            <MailCheck className="size-5" />
          </span>
          <h1 className="mt-4 text-2xl font-bold tracking-wide uppercase">Check your email</h1>
          <p className="mt-2 text-sm leading-relaxed text-fg-muted">
            We sent a confirmation link to <span className="font-medium text-fg">{email}</span>. Open it to finish creating your account.
          </p>
          {AUTH_MODE === 'mock' && (
            <Button variant="outline" className="mt-5 w-full" onClick={simulateConfirm}>
              Simulate confirming the email (demo)
            </Button>
          )}
          <p className="mt-5 text-center text-xs">
            Already confirmed?{' '}
            <Link to="/login" className="font-medium underline">
              Log in
            </Link>
          </p>
        </div>
      </AuthLayout>
    )
  }

  const [title, body] = HEADLINES[step - 1]!

  return (
    <AuthLayout title={title} body={body}>
      <Stepper step={step} />
      <div key={step} className={fallbackAnim}>
        {step === 1 && (
          <>
            <h1 className="text-3xl font-bold tracking-wide uppercase">Sign up</h1>
            <p className="mt-2 text-sm text-fg-muted">Start with your work email. You’ll add your name and a password next. An administrator approves new accounts.</p>
            <div className="mt-5">
              <GoogleButton label="Sign up with Google" onClick={google} />
            </div>
            <OrDivider />
            <form
              onSubmit={(e) => {
                e.preventDefault()
                next1()
              }}
              noValidate
            >
              <IconInput
                icon={Mail}
                id="email"
                type="email"
                autoComplete="email"
                placeholder="Email"
                aria-label="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <FieldError>{errors.email}</FieldError>
              <Button type="submit" className="mt-5 h-11 rounded-full px-9 font-bold tracking-wider uppercase">
                Continue
              </Button>
            </form>
            <Terms />
            <p className="mt-3 text-center text-xs">
              Already a user?{' '}
              <Link to="/login" className="font-medium underline">
                Log in
              </Link>
            </p>
          </>
        )}

        {step === 2 && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              next2()
            }}
            noValidate
          >
            <h1 className="text-3xl font-bold tracking-wide uppercase">Your name</h1>
            <p className="mt-2 text-sm text-fg-muted">Your administrator sees this name when approving your account.</p>
            <div className="mt-5 space-y-3">
              <div>
                <IconInput
                  icon={User}
                  id="first"
                  autoComplete="given-name"
                  placeholder="First name"
                  aria-label="First name"
                  value={first}
                  onChange={(e) => setFirst(e.target.value)}
                />
                <FieldError>{errors.first}</FieldError>
              </div>
              <div>
                <IconInput icon={User} id="last" autoComplete="family-name" placeholder="Last name" aria-label="Last name" value={last} onChange={(e) => setLast(e.target.value)} />
                <FieldError>{errors.last}</FieldError>
              </div>
            </div>
            <Button type="submit" className="mt-5 h-11 rounded-full px-9 font-bold tracking-wider uppercase">
              Continue
            </Button>
            <button type="button" onClick={() => setStep(1)} className="mt-3 w-full text-center text-xs text-fg-muted hover:text-fg">
              Go back
            </button>
          </form>
        )}

        {step === 3 && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
            noValidate
          >
            <h1 className="text-3xl font-bold tracking-wide uppercase">Password</h1>
            <p className="mt-2 text-sm text-fg-muted">Use at least 12 characters with upper- and lower-case letters, a number and a symbol.</p>
            <div className="mt-4 flex items-center gap-2 rounded-full border border-border px-4.5 py-2.5 text-xs">
              <Mail className="size-4 text-fg-muted" /> {email || 'user@example.com'}
            </div>
            <div className="mt-3" />
            <PasswordInput id="pw" placeholder="Create password" aria-label="Create password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
            <div className="mt-2 grid grid-cols-4 gap-1.5" aria-hidden>
              {[1, 2, 3, 4].map((i) => (
                <span key={i} className={cn('h-1 rounded-full', i <= strength.score ? (strength.score >= 3 ? 'bg-grade-2' : 'bg-gold') : 'bg-muted')} />
              ))}
            </div>
            <p className="mt-1 text-[11px] text-fg-muted" aria-live="polite">
              {pw ? strength.label : ' '}
            </p>
            <FieldError>{errors.pw}</FieldError>
            {errors.form && <p className="mt-2 rounded-md bg-danger/10 px-3 py-2 text-xs text-danger">{errors.form}</p>}
            <Button type="submit" className="mt-5 h-11 rounded-full px-9 font-bold tracking-wider uppercase" disabled={busy}>
              {busy ? 'Creating account…' : 'Create account'}
            </Button>
            <Terms />
            <button type="button" onClick={() => setStep(2)} className="mt-3 w-full text-center text-xs text-fg-muted hover:text-fg">
              Go back
            </button>
          </form>
        )}
      </div>
    </AuthLayout>
  )
}

function Stepper({ step }: { step: Step }) {
  return (
    <ol className="mb-6 grid grid-cols-3 gap-2">
      {STEPS.map((label, i) => {
        const reached = i + 1 <= step
        return (
          <li key={label} aria-current={i + 1 === step ? 'step' : undefined} className={cn('text-xs', reached ? 'font-semibold text-fg' : 'text-fg-muted')}>
            <span className={cn('mb-2 block h-1 rounded-full', reached ? 'bg-primary' : 'bg-muted')} aria-hidden />
            {i + 1 < step && <Check className="mr-1 inline size-3 text-primary" aria-hidden />}
            {label}
          </li>
        )
      })}
    </ol>
  )
}
