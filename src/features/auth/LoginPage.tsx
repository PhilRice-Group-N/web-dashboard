import { useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { login } from '@/api'
import { useAuth } from '@/store'
import { RiceMacro } from '@/components/illustrations'
import { Button } from '@/components/ui/button'
import { FieldError, Input } from '@/components/ui/primitives'
import { AuthBrand, AuthLayout, GoogleButton, OrDivider, PasswordInput, Terms } from './AuthLayout'

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})
type Values = z.infer<typeof schema>

export default function LoginPage() {
  const navigate = useNavigate()
  const { redirect } = useSearch({ from: '/login' })
  const setUser = useAuth((s) => s.setUser)
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) })

  const finish = async (email: string, password: string) => {
    try {
      setError(null)
      const user = await login(email, password)
      setUser(user)
      // Client-side navigation (not a full reload) so the view transition plays.
      if (redirect) navigate({ href: redirect })
      else navigate({ to: '/results' })
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <AuthLayout
      aside={
        <>
          <AuthBrand />
          <div className="lg:mt-10">
            <h1 className="font-serif text-4xl leading-none sm:text-5xl lg:text-6xl">Welcome back</h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-forest-fg/75">Sign in to review today’s scans, monitor your devices and track grade trends across regions.</p>
            <ul className="mt-6 hidden space-y-3 text-xs sm:block">
              {['Real-time grading', 'Fleet monitoring', 'PNS-compliant reports'].map((t) => (
                <li key={t} className="flex items-center gap-3">
                  <span className="size-5 rounded-full bg-gold" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-auto hidden overflow-hidden rounded-xl lg:block">
            <RiceMacro className="aspect-[2.3/1] w-full" />
          </div>
        </>
      }
    >
      <h2 className="font-serif text-2xl">Sign in</h2>
      <p className="mt-1 text-xs text-fg-muted">Use your organisation account to continue.</p>
      <div className="mt-5">
        <GoogleButton onClick={() => finish('user@example.com', 'google-oauth')} />
      </div>
      <OrDivider />
      <form onSubmit={handleSubmit((v) => finish(v.email, v.password))} className="space-y-3" noValidate>
        <div>
          <Input type="email" autoComplete="email" placeholder="Enter Your Email" aria-label="Email" {...register('email')} />
          <FieldError>{errors.email?.message}</FieldError>
        </div>
        <div>
          <PasswordInput autoComplete="current-password" placeholder="Enter Password" aria-label="Password" {...register('password')} />
          <FieldError>{errors.password?.message}</FieldError>
        </div>
        <div className="text-right">
          <a href="#" className="text-[11px] text-fg-muted underline">
            Forgot password?
          </a>
        </div>
        {error && <p className="rounded-md bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Continue'}
        </Button>
      </form>
      <Terms />
      <p className="mt-4 text-center text-xs">
        Need an account?{' '}
        <Link to="/register" className="font-medium underline">
          Sign up
        </Link>
      </p>
      <p className="mt-4 rounded-md bg-muted px-3 py-2 text-center text-[11px] text-fg-muted">Demo: any email + any 8-character password.</p>
    </AuthLayout>
  )
}
