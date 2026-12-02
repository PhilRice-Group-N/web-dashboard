import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'

export function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="eyebrow">404</p>
      <h1 className="font-serif text-4xl">Page not found</h1>
      <p className="max-w-sm text-sm text-fg-muted">The page you’re looking for doesn’t exist or has moved.</p>
      <Button asChild>
        <Link to="/">Go home</Link>
      </Button>
    </div>
  )
}
