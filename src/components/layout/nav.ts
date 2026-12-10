import { BarChart3, ClipboardCheck, ClipboardList, Cpu, Leaf, Lightbulb, UsersRound, type LucideIcon } from 'lucide-react'
import { canAccess, type Role } from '@/auth'

/** Dashboard navigation. Documentation is linked from the public landing header only. */
export interface NavItem {
  to: '/results' | '/devices' | '/analytics' | '/test-grading' | '/suggestions' | '/tasks' | '/users'
  label: string
  icon: LucideIcon
  /** Shown in the phone bottom tab bar */
  mobileTab?: boolean
  /** Sidebar group; admin tools sit under their own heading. */
  section?: 'admin'
}

export const NAV: NavItem[] = [
  { to: '/results', label: 'Results', icon: BarChart3, mobileTab: true },
  { to: '/devices', label: 'Devices', icon: Cpu, mobileTab: true },
  { to: '/analytics', label: 'Analytics', icon: Leaf, mobileTab: true },
  { to: '/test-grading', label: 'Test grading', icon: ClipboardCheck },
  { to: '/suggestions', label: 'Suggestions', icon: Lightbulb, mobileTab: true },
  { to: '/tasks', label: 'Evaluation tasks', icon: ClipboardList, mobileTab: true },
  { to: '/users', label: 'Users', icon: UsersRound, section: 'admin' },
]

/** Navigation items the role may open (see PAGE_ACCESS in src/auth/roles.ts). */
export const navFor = (role: Role | undefined) => (role ? NAV.filter((n) => canAccess(role, n.to)) : [])
