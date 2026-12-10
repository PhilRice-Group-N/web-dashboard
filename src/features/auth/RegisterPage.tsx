import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Check, Circle, MailCheck } from 'lucide-react'
import { z } from 'zod'
import { AUTH_MODE, AuthProviderError, getProvider, resolveSession, startAuth } from '@/auth'
import type { createMockProvider } from '@/auth/mockProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import { AuthIntro, AuthLayout, AuthTitle, Field, GoogleButton, inputClass, IntroPanel, Notice, OrDivider, PasswordInput, Terms, Track } from './AuthLayout'

export function passwordStrength(pw: string) {
  let score = 0
  if (pw.length >= 8) score++
  if (pw.length >= 12) score++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++
  return { score, label: ['Too short', 'Weak password', 'Fair password', 'Good password', 'Strong password'][score]! }
}

const schema = z.object({
  first: z.string().trim().min(1, 'Required'),
  last: z.string().trim().min(1, 'Required'),
  email: z.string().email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .refine((pw) => passwordStrength(pw).score >= 2, 'Add one of the extras listed below.'),
})
type Values = z.infer<typeof schema>

export default function RegisterPage() {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  /** Set once sign-up is accepted and the user must confirm their email before a session exists. */
  const [sentTo, setSentTo] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { first: '', last: '', email: '', password: '' } })
  const password = useWatch({ control, name: 'password' })

  const submit = async ({ first, last, email, password }: Values) => {
    try {
      setError(null)
      await startAuth()
      const { needsEmailConfirmation } = await getProvider().signUp({ email, password, displayName: `${first} ${last}` })
      if (needsEmailConfirmation) {
        setSentTo(email)
      } else {
        // New accounts have no role until an admin approves them, so this lands on "Awaiting approval".
        await resolveSession()
        navigate({ to: '/account' })
      }
    } catch (e) {
      setError(e instanceof AuthProviderError ? e.message : 'Could not create your account. Please try again.')
    }
  }

  const google = async () => {
    try {
      setError(null)
      await startAuth()
      await getProvider().signInWithGoogle(`${location.origin}/auth/callback`)
    } catch (e) {
      setError(e instanceof AuthProviderError ? e.message : 'Google sign-up failed. Please try again.')
    }
  }

  /** Development only: stands in for clicking the confirmation link in the email. */
  const simulateConfirm = async () => {
    ;(getProvider() as ReturnType<typeof createMockProvider>).confirmEmail(sentTo!)
    await resolveSession()
    navigate({ to: '/account' })
  }

  if (sentTo) {
    return (
      <AuthLayout>
        <div role="status">
          <span className="flex size-11 items-center justify-center rounded-xl bg-muted text-primary">
            <MailCheck className="size-5" />
          </span>
          <div className="mt-4">
            <AuthTitle>Check your email</AuthTitle>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-fg-muted">
            We sent a confirmation link to <span className="font-medium break-all text-fg">{sentTo}</span>. Open it to finish creating your account.
          </p>
          <div className="mt-6">
            <Track stage={2} />
          </div>
          {AUTH_MODE === 'mock' && (
            <Button variant="outline" className="mt-5 h-11 w-full justify-center" onClick={simulateConfirm}>
              Simulate confirming the email (demo)
            </Button>
          )}
          <p className="mt-5 text-sm">
            Already confirmed?{' '}
            <Link to="/login" className="font-medium text-primary underline-offset-2 hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </AuthLayout>
    )
  }

  const text = (name: 'first' | 'last' | 'email', label: string, autoComplete: string, type = 'text') => (
    <Field id={name} label={label} error={errors[name]?.message}>
      <Input id={name} type={type} autoComplete={autoComplete} className={inputClass} aria-invalid={!!errors[name]} aria-describedby={`${name}-error`} {...register(name)} />
    </Field>
  )

  return (
    <AuthLayout
      tabs
      intro={
        <AuthIntro
          eyebrow="New account"
          title="Join GrainVision."
          body="Sign up with your name and email. An administrator approves each account and assigns your role: researcher, operator or evaluator."
        >
          <IntroPanel>
            <div className="mb-4 text-[10px] font-semibold tracking-[0.12em] text-gold uppercase">How access works</div>
            <Track stage={1} dark />
          </IntroPanel>
        </AuthIntro>
      }
    >
      <AuthTitle sub="An administrator approves new accounts and assigns your role.">Sign up</AuthTitle>
      <form onSubmit={handleSubmit(submit)} className="mt-5 space-y-3" noValidate>
        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          {text('first', 'First name', 'given-name')}
          {text('last', 'Last name', 'family-name')}
        </div>
        {text('email', 'Email', 'email', 'email')}
        <Field id="password" label="Password" error={errors.password?.message}>
          <PasswordInput id="password" autoComplete="new-password" aria-invalid={!!errors.password} aria-describedby="password-error password-rules" {...register('password')} />
        </Field>
        <PasswordRules password={password} />
        {error && <Notice>{error}</Notice>}
        <Button type="submit" caps className="h-11 w-full justify-center" disabled={isSubmitting}>
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
      <OrDivider />
      <GoogleButton label="Sign up with Google" onClick={google} />
      <Terms />
      <p className="mt-4 text-sm">
        Already a user?{' '}
        <Link to="/login" className="font-medium text-primary underline-offset-2 hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  )
}

/** Mirrors the schema: 8+ characters, plus at least one of the extras. */
function PasswordRules({ password }: { password: string }) {
  const rule = (ok: boolean, label: string) => (
    <li className={cn('flex items-center gap-2', ok ? 'text-fg' : 'text-fg-muted')}>
      {ok ? <Check className="size-3.5 shrink-0" aria-hidden /> : <Circle className="size-3.5 shrink-0" aria-hidden />}
      {label}
      <span className="sr-only">{ok ? ' (met)' : ' (not met)'}</span>
    </li>
  )
  return (
    <div id="password-rules" className="space-y-1 text-xs">
      <ul>{rule(password.length >= 8, 'At least 8 characters')}</ul>
      <p className="text-fg-muted">Plus at least one of:</p>
      <ul className="space-y-1">
        {rule(/[A-Z]/.test(password) && /[a-z]/.test(password), 'Upper and lower case letters')}
        {rule(/\d/.test(password) && /[^A-Za-z0-9]/.test(password), 'A number and a symbol')}
        {rule(password.length >= 12, '12 or more characters')}
      </ul>
    </div>
  )
}
