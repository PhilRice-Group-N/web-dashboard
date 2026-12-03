import { Cpu, LayoutDashboard, Server, Sparkles, type LucideIcon } from 'lucide-react'

export type PartId = 'edge' | 'model' | 'api' | 'dashboard'
export type Link = 'builds' | 'tests' | 'leads'

export interface Member {
  /** First name, shown on the page. */
  name: string
  surname: string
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
  { id: 'edge', name: 'Edge device', repo: 'edge-client', icon: Cpu, body: 'Raspberry Pi kiosk that captures white-LED and infrared images.' },
  { id: 'model', name: 'AI model', repo: 'ai-training-model', icon: Sparkles, body: 'Detects and classifies every grain in the image pair.' },
  { id: 'api', name: 'API server', repo: 'api-server', icon: Server, body: 'Receives scans, runs the model and grades per PNS/BAFS 290:2025.' },
  { id: 'dashboard', name: 'Dashboard', repo: 'web-dashboard', icon: LayoutDashboard, body: 'Where analysts review results, correct grains and track quality.' },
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
    roles: ['Frontend', 'Project Manager'],
    blurb: 'Built the web dashboard and manages the project.',
    email: 'arbioljohnlyster25@gmail.com',
    photo: '/team/arbiol.jpg',
    focus: '55% 30%',
    parts: { ...ALL('leads'), dashboard: 'builds' },
  },
  {
    name: 'Joshua',
    surname: 'Arco',
    roles: ['Edge Client', 'AI Training'],
    blurb: 'Built the edge client and trained the AI model.',
    email: 'johnjoshua@gmail.com',
    photo: '/team/arco.jpg',
    focus: '50% 40%',
    parts: { edge: 'builds', model: 'builds' },
  },
  {
    name: 'Clyde',
    surname: 'Perez',
    roles: ['AI Training', 'QA Tester'],
    blurb: 'Trained the AI model and tests the system.',
    email: 'johnclyde@gmail.com',
    photo: '/team/perez.jpg',
    focus: '50% 40%',
    parts: { ...ALL('tests'), model: 'builds' },
  },
  {
    name: 'Kevin',
    surname: 'Muyco',
    roles: ['Edge Client', 'Backend'],
    blurb: 'Helped build the edge client and the API server.',
    email: 'johnkevin@gmail.com',
    photo: '/team/muyco.jpg',
    focus: '55% 40%',
    parts: { edge: 'builds', api: 'builds' },
  },
  {
    name: 'Angelo',
    surname: 'Singson',
    roles: ['QA Tester'],
    blurb: 'Tests the system end to end.',
    email: 'johnangelo@gmail.com',
    photo: '/team/singson.jpg',
    focus: '80% 45%',
    parts: ALL('tests'),
  },
]

export const LINK_VERB: Record<Link, string> = { builds: 'Built by', tests: 'Tested by', leads: 'Led by' }
