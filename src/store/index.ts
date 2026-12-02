import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User } from '@/api/types'
import { setApiUser } from '@/api'

type Theme = 'light' | 'dark'

interface UiState {
  theme: Theme
  region: string | 'all'
  sidebarCollapsed: boolean
  setTheme: (t: Theme) => void
  toggleTheme: () => void
  setRegion: (r: string | 'all') => void
  toggleSidebar: () => void
}

function applyTheme(t: Theme) {
  document.documentElement.classList.toggle('dark', t === 'dark')
  // Browser-tab icon follows the palette (official SVGs in /public).
  const icon = document.getElementById('favicon') as HTMLLinkElement | null
  if (icon) icon.href = `/favicon-${t}.svg`
}

const prefersDark = typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches

export const useUi = create<UiState>()(
  persist(
    (set, get) => ({
      theme: prefersDark ? 'dark' : 'light',
      region: 'all',
      sidebarCollapsed: false,
      setTheme: (theme) => {
        applyTheme(theme)
        set({ theme })
      },
      toggleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
      setRegion: (region) => set({ region }),
      toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),
    }),
    { name: 'gv-ui', onRehydrateStorage: () => (s) => s && applyTheme(s.theme) },
  ),
)

interface AuthState {
  user: User | null
  setUser: (u: User | null) => void
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      setUser: (user) => {
        setApiUser(user)
        set({ user })
      },
    }),
    { name: 'gv-auth', onRehydrateStorage: () => (s) => s && setApiUser(s.user) },
  ),
)

export const isAuthed = () => !!useAuth.getState().user
