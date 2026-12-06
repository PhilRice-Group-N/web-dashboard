import { useEffect, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { ensureSession, homeFor, resolveSession } from '@/auth'
import { isSafeRedirect } from '@/lib/utils'
import { AuthBrand, AuthLayout } from './AuthLayout'

/** Return point for Google sign-in and email-confirmation links. Supabase finishes the sign-in from the URL; then we route by account status. */
export default function AuthCallbackPage() {
  const navigate = useNavigate()
  const [error] = useState(() => {
    const p = new URLSearchParams(location.search + location.hash.replace(/^#/, '&'))
    return p.get('error_description')
  })

  useEffect(() => {
    if (error) return
    let cancelled = false
    void (async () => {
      await ensureSession()
      const s = await resolveSession()
      if (cancelled) return
      const redirect = new URLSearchParams(location.search).get('redirect')
      if (s.status === 'active') {
        if (isSafeRedirect(redirect)) navigate({ href: redirect })
        else navigate({ to: homeFor(s.user.role) })
      } else if (s.status === 'signed_out') navigate({ to: '/login' })
      else navigate({ to: '/account' })
    })()
    return () => {
      cancelled = true
    }
  }, [error, navigate])

  return (
    <AuthLayout aside={<AuthBrand />}>
      {error ? (
        <div role="alert">
          <h2 className="font-serif text-2xl">Sign-in didn’t complete</h2>
          <p className="mt-2 text-sm text-fg-muted">{error}</p>
          <Link to="/login" className="mt-5 inline-block text-sm font-medium underline">
            Back to log in
          </Link>
        </div>
      ) : (
        <div className="flex items-center gap-3 py-6 text-sm text-fg-muted" role="status">
          <Loader2 className="size-5 animate-spin" /> Signing you in…
        </div>
      )}
    </AuthLayout>
  )
}
