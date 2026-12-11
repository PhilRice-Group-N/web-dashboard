import { Cpu, LayoutDashboard, Server, Sparkles, type LucideIcon } from 'lucide-react'

export type PartId = 'edge' | 'model' | 'api' | 'dashboard'
export type Link = 'builds' | 'tests' | 'leads'

export interface Member {
  /** First name, shown on the page. */
  name: string
  surname: string
  /** Full name as written in the proposal. */
  fullName: string
  roles: string[]
  /** One-line summary shown in the contact section. */
  blurb: string
  email: string
  photo?: string
  /** CSS object-position for the photo crop (default: center). */
  focus?: string
  parts: Partial<Record<PartId, Link>>
}

export interface Part {
  id: PartId
  name: string
  repo: string
  icon: LucideIcon
  body: string
}

/** The four parts of the system, in data-flow order. */
export const PARTS: Part[] = [
  { id: 'edge', name: 'Edge device', repo: 'edge-client', icon: Cpu, body: 'Raspberry Pi 5 with one NoIR camera: captures each frame under white light and 850 nm NIR.' },
  { id: 'model', name: 'AI model', repo: 'ai-training-model', icon: Sparkles, body: 'YOLO26n-seg segments each kernel and its chalky region from the aligned RGB-NIR image.' },
  { id: 'api', name: 'API server', repo: 'api-server', icon: Server, body: 'Stores runs and kernels, computes R_chalk results and the estimated PNS grade.' },
  { id: 'dashboard', name: 'Dashboard', repo: 'web-dashboard', icon: LayoutDashboard, body: 'Where researchers review chalkiness results, compare models and export kernel data.' },
]

const ALL = (link: Link) => ({ edge: link, model: link, api: link, dashboard: link })

/**
 * Who works on what (from the team, 2026-12-03). `builds` = built or trained it;
 * `tests` = QA across the system; `leads` = project management across every part.
 */
export const TEAM: Member[] = [
  {
    name: 'Lyster',
    surname: 'Arbiol',
    fullName: 'John Lyster T. Arbiol',
    roles: ['Frontend', 'Project Manager'],
    blurb: 'Built the web dashboard and manages the project.',
    email: 'arbioljohnlyster25@gmail.com',
    photo: '/team/arbiol.webp',
    focus: '55% 30%',
    parts: { ...ALL('leads'), dashboard: 'builds' },
  },
  {
    name: 'Joshua',
    surname: 'Arco',
    fullName: 'Joshua D. Arco',
    roles: ['Edge Client', 'AI Training'],
    blurb: 'Built the edge client and trained the AI model.',
    email: 'arcojoshua21@gmail.com',
    photo: '/team/arco.webp',
    focus: '50% 40%',
    parts: { edge: 'builds', model: 'builds' },
  },
  {
    name: 'Clyde',
    surname: 'Perez',
    fullName: 'John Clyde J. Perez',
    roles: ['AI Training', 'QA Tester'],
    blurb: 'Trained the AI model and tests the system.',
    email: 'perezjohnclyde21@gmail.com',
    photo: '/team/perez.webp',
    focus: '50% 40%',
    parts: { ...ALL('tests'), model: 'builds' },
  },
  {
    name: 'Kevin',
    surname: 'Muyco',
    fullName: 'John Kevin S. Muyco',
    roles: ['Edge Client', 'Backend'],
    blurb: 'Helped build the edge client and the API server.',
    email: 'jmuyco454@gmail.com',
    photo: '/team/muyco.webp',
    focus: '55% 40%',
    parts: { edge: 'builds', api: 'builds' },
  },
  {
    name: 'Angelo',
    surname: 'Singson',
    fullName: 'Sol Angelo C. Singson',
    roles: ['QA Tester'],
    blurb: 'Tests the system end to end.',
    email: 'solangelosingson@gmail.com',
    photo: '/team/singson.webp',
    focus: '80% 45%',
    parts: ALL('tests'),
  },
]

export const LINK_VERB: Record<Link, string> = { builds: 'Built by', tests: 'Tested by', leads: 'Led by' }
