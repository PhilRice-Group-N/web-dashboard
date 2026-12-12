import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { router } from './router'
import { queryClient } from './lib/queryClient'
import { startAuth } from './auth'
import './styles.css'

// The router starts a view transition per navigation but never handles a skipped one, so clicking again before a page
// finishes its transition logged an uncaught AbortError (InvalidStateError when the tab is hidden). Both are expected; other errors still surface.
window.addEventListener('unhandledrejection', (e) => {
  if (e.reason instanceof DOMException && (e.reason.name === 'AbortError' || e.reason.name === 'InvalidStateError') && /transition/i.test(e.reason.message)) e.preventDefault()
})

// Starts the session check in the background; public pages render immediately, guarded routes wait for it.
void startAuth()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
