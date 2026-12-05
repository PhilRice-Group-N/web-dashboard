import { useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate } from '@tanstack/react-router'
import { Check, Mail, MailCheck } from 'lucide-react'
import { z } from 'zod'
import { AUTH_MODE, AuthProviderError, getProvider, resolveSession, startAuth } from '@/auth'
import type { createMockProvider } from '@/auth/mockProvider'
import { ForestCanopy } from '@/components/illustrations'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import { AuthBrand, AuthLayout, GoogleButton, OrDivider, PasswordInput, Terms } from './AuthLayout'

type Step = 1 | 2 | 3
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
      <AuthLayout
        aside={
          <>
            <AuthBrand />
            <div className="lg:mt-10">
              <h1 className="font-serif text-3xl">Almost there</h1>
              <p className="mt-3 max-w-md text-sm text-forest-fg/75">After you confirm your email, an administrator approves your account and assigns your role.</p>
            </div>
          </>
        }
      >
        <div role="status">
          <span className="flex size-10 items-center justify-center rounded-full bg-muted text-fg-muted">
            <MailCheck className="size-5" />
          </span>
          <h2 className="mt-4 font-serif text-2xl">Check your email</h2>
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

  return (
    <AuthLayout
      aside={
        <div key={step} className={cn('flex flex-1 flex-col gap-6', fallbackAnim)}>
          <Aside step={step} name={`${first} ${last}`.trim()} email={email} />
        </div>
      }
    >
      <div key={step} className={fallbackAnim}>
        {step === 1 && (
          <>
            <h2 className="font-serif text-2xl leading-tight">Create your GrainVision account</h2>
            <p className="mt-2 text-xs text-fg-muted">Start with your work email. You’ll add your name and a password next. An administrator approves new accounts.</p>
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
              <Label htmlFor="email" className="eyebrow">
                Email address
              </Label>
              <Input id="email" type="email" autoComplete="email" placeholder="Enter Your Email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <FieldError>{errors.email}</FieldError>
              <Button type="submit" className="mt-4 w-full">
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
            <div className="eyebrow">Profile details</div>
            <h2 className="mt-2 font-serif text-2xl">Tell us about yourself</h2>
            <p className="mt-2 text-xs text-fg-muted">Your administrator sees this name when approving your account.</p>
            <div className="mt-5 space-y-3">
              <div>
                <Label htmlFor="first">First Name</Label>
                <Input id="first" autoComplete="given-name" placeholder="Juan" value={first} onChange={(e) => setFirst(e.target.value)} />
                <FieldError>{errors.first}</FieldError>
              </div>
              <div>
                <Label htmlFor="last">Last Name</Label>
                <Input id="last" autoComplete="family-name" placeholder="Dela Cruz" value={last} onChange={(e) => setLast(e.target.value)} />
                <FieldError>{errors.last}</FieldError>
              </div>
            </div>
            <Button type="submit" caps className="mt-5 w-full">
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
            <div className="eyebrow">Step 3 of 3</div>
            <h2 className="mt-2 font-serif text-2xl">Create your password</h2>
            <p className="mt-2 text-xs text-fg-muted">Use at least 12 characters with upper- and lower-case letters, a number and a symbol.</p>
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2.5 text-xs">
              <Mail className="size-4 text-fg-muted" /> {email || 'user@example.com'}
            </div>
            <Label htmlFor="pw" className="eyebrow mt-4">
              Create password
            </Label>
            <PasswordInput id="pw" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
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
            <Button type="submit" caps className="mt-4 w-full" disabled={busy}>
              {busy ? 'Creating account…' : 'Create account'}
            </Button>
            <Terms />
            <button type="button" onClick={() => setStep(2)} className="mt-2 text-xs text-fg-muted hover:text-fg">
              Go back
            </button>
          </form>
        )}
      </div>
    </AuthLayout>
  )
}

function Aside({ step, name, email }: { step: Step; name: string; email: string }) {
  const chips = (
    <div className="flex flex-wrap gap-2">
      {STEPS.map((label, i) => {
        const n = i + 1
        const done = n < step
        const active = n === step
        return (
          <span
            key={label}
            className={cn(
              'inline-flex h-9 items-center gap-2 rounded-lg px-3 text-[11px] font-semibold tracking-[0.06em] uppercase',
              done && 'bg-gold text-forest',
              active && 'bg-primary text-white',
              !done && !active && 'bg-[#e9e1cf] text-forest',
            )}
          >
            <span
              className={cn(
                'flex size-5 items-center justify-center rounded-full text-[10px]',
                done ? 'bg-forest text-gold' : active ? 'bg-white text-primary' : 'bg-forest text-white',
              )}
            >
              {done ? <Check className="size-3" /> : n}
            </span>
            {label}
          </span>
        )
      })}
    </div>
  )

  return (
    <>
      <AuthBrand right={`Step ${step} of 3`} />
      {step === 1 && (
        <>
          {chips}
          <div>
            <h1 className="font-serif text-3xl">Create your account</h1>
            <p className="mt-3 max-w-md text-sm text-forest-fg/75">
              Sign up once. After an administrator approves you and assigns your role, you can review chalkiness results from your devices.
            </p>
          </div>
          <div className="hidden overflow-hidden rounded-xl lg:block">
            <ForestCanopy className="aspect-[16/10] w-full" />
          </div>
        </>
      )}
      {step === 2 && (
        <>
          <div>
            <h1 className="font-serif text-3xl">Tell us about yourself</h1>
            <p className="mt-3 max-w-md text-sm text-forest-fg/75">Your name helps your administrator recognise you when approving your account.</p>
          </div>
          {chips}
          <div className="relative hidden flex-1 lg:block" aria-hidden>
            <span className="absolute top-0 left-0 size-24 rounded-[0_50%_50%_50%] bg-white/5" />
            <span className="absolute top-1/2 left-1/2 size-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/5" />
            <span className="absolute right-0 bottom-0 size-20 rounded-[50%_50%_0_50%] bg-white/5" />
          </div>
        </>
      )}
      {step === 3 && (
        <>
          {chips}
          <div>
            <h1 className="font-serif text-3xl">Create a secure password to complete your account.</h1>
            <p className="mt-3 max-w-md text-sm text-forest-fg/75">Review your details below before finishing.</p>
          </div>
          <div className="rounded-xl bg-[#f3ecdc] p-5 text-fg">
            <div className="eyebrow !text-fg">Personal data</div>
            <dl className="mt-3 divide-y divide-border text-xs">
              <div className="flex justify-between py-2.5">
                <dt className="text-fg-muted">Full name</dt>
                <dd className="font-semibold">{name || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-fg-muted">Email address</dt>
                <dd className="truncate font-semibold">{email || '—'}</dd>
              </div>
            </dl>
          </div>
        </>
      )}
    </>
  )
}
