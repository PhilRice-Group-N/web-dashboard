import { BarChart3, ClipboardCheck, Cpu, Leaf, Lightbulb, type LucideIcon } from 'lucide-react'

/** Dashboard navigation. Documentation is linked from the public landing header only. */
export interface NavItem {
  to: '/results' | '/devices' | '/analytics' | '/test-grading' | '/suggestions'
  label: string
  icon: LucideIcon
  superadmin?: boolean
  /** Shown in the phone bottom tab bar */
  mobileTab?: boolean
}

export const NAV: NavItem[] = [
  { to: '/results', label: 'Results', icon: BarChart3, mobileTab: true },
  { to: '/devices', label: 'Devices', icon: Cpu, mobileTab: true },
  { to: '/analytics', label: 'Analytics', icon: Leaf, mobileTab: true },
  { to: '/test-grading', label: 'Test Grading', icon: ClipboardCheck, superadmin: true },
  { to: '/suggestions', label: 'Suggestions', icon: Lightbulb, mobileTab: true },
]
