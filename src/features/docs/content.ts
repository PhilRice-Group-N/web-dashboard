export type Block =
  | { t: 'p'; text: string }
  | { t: 'h2'; id: string; text: string }
  | { t: 'list'; items: string[] }
  | { t: 'callout'; tone: 'tip' | 'warning'; title: string; text: string }
  | { t: 'cards'; items: { title: string; text: string; to: string; icon: 'results' | 'devices' | 'analytics' | 'grading' }[] }
  | { t: 'gradeTable' }
  | { t: 'code'; text: string }

export interface DocPage {
  slug: string
  title: string
  section: string
  badge?: string
  blocks: Block[]
}

export const SECTIONS = ['Getting Started', 'Using the Dashboard', 'Grading & Standards', 'Edge Client', 'Technical Reference'] as const

const p = (text: string): Block => ({ t: 'p', text })
const h2 = (text: string): Block => ({ t: 'h2', id: text.toLowerCase().replace(/[^a-z0-9]+/g, '-'), text })

export const DOCS: DocPage[] = [
  {
    slug: 'introduction',
    section: 'Getting Started',
    title: 'Introduction',
    badge: 'PNS/BAFS 290:2025',
    blocks: [
      p(
        'This documentation covers the rice analytics platform for operators, administrators and developers. It explains how samples are captured on an edge device, how they are graded against the Philippine National Standard, and how to review results in the dashboard.',
      ),
      h2('Explore'),
      {
        t: 'cards',
        items: [
          { title: 'Results', text: 'Browse every graded scan, filter by device or date, and open a scan to review individual grains.', to: 'results', icon: 'results' },
          { title: 'Devices', text: 'Monitor the Raspberry Pi fleet: status, telemetry, events and recent scans per device.', to: 'devices', icon: 'devices' },
          { title: 'Analytics', text: 'Track grade distribution, limiting factors and regional performance over time.', to: 'analytics', icon: 'analytics' },
          { title: 'Grading & standards', text: 'Understand the seven PNS grades and the five factors that decide them.', to: 'quality-grades', icon: 'grading' },
        ],
      },
      h2('What this guide covers'),
      p(
        'Getting Started explains roles and the main screens. Using the Dashboard walks through each page. Grading & Standards documents the thresholds used to compute grades. Edge Client covers installing and operating the capture device. Technical Reference describes the API and data model.',
      ),
      h2('Getting started'),
      p('Sign in with your organisation account, then open Results to see the latest scans. If you are an administrator, start in Devices to confirm your analyzers are online.'),
      { t: 'callout', tone: 'tip', title: 'Young shoot', text: 'New to the platform? Read “Dashboard overview” next — it takes about five minutes.' },
      {
        t: 'callout',
        tone: 'warning',
        title: 'Warning',
        text: 'Grades produced by the system are decision support. Certified grading for trade still requires an accredited inspector.',
      },
    ],
  },
  {
    slug: 'dashboard-overview',
    section: 'Getting Started',
    title: 'Dashboard overview',
    blocks: [
      p(
        'The dashboard is organised around a left navigation (a bottom tab bar on phones). Each page shares a top bar with global search (⌘K / Ctrl+K), a region filter and a theme toggle.',
      ),
      {
        t: 'list',
        items: [
          'Results — the feed of graded scans.',
          'Devices — fleet directory and per-device health.',
          'Analytics — charts and exports.',
          'Test Grading — upload image pairs and analyse them (admins, researchers and operators).',
          'Evaluation tasks — blind kernel assessments for evaluators.',
          'Suggestions — share ideas with the team.',
        ],
      },
    ],
  },
  {
    slug: 'first-login-and-roles',
    section: 'Getting Started',
    title: 'First login & roles',
    blocks: [
      p(
        'There are two roles. Users can view results, devices and analytics, correct grain labels and submit suggestions. Superadmins can also run Test Grading and see cross-region comparisons.',
      ),
      h2('Registering'),
      p('Registration takes three steps: your email, your name and a password. You can also continue with Google.'),
    ],
  },
  {
    slug: 'results',
    section: 'Using the Dashboard',
    title: 'Results',
    blocks: [
      p(
        'Results lists every scan with its status, grade, limiting factor, device, operator and capture time. Use the tabs to focus on scans that need attention (failed, pending, Grade 5 or Off-grade) or that were corrected.',
      ),
      p('Click a row to open the preview drawer, then “Open scan” for the full detail view where you can reclassify individual grains.'),
    ],
  },
  {
    slug: 'devices',
    section: 'Using the Dashboard',
    title: 'Devices',
    blocks: [
      p(
        'The fleet directory shows device counts, a region map, filters and a card per device. Select a device to see telemetry rings, grade distribution, recent scans and its event timeline.',
      ),
    ],
  },
  {
    slug: 'analytics',
    section: 'Using the Dashboard',
    title: 'Analytics',
    blocks: [
      p(
        'Analytics aggregates scans in the selected date range. Use Filter range to change dates, station and grade focus. Add chart lets you build custom charts with a primary and secondary metric, chart type, granularity and aggregation. Save the view as a preset to reuse it.',
      ),
    ],
  },
  {
    slug: 'test-grading',
    section: 'Using the Dashboard',
    title: 'Test Grading',
    blocks: [p('Superadmins can upload White-LED and IR image pairs to grade them without an edge device. Results are stored as normal scans tagged with the session name.')],
  },
  {
    slug: 'how-grading-works',
    section: 'Grading & Standards',
    title: 'How grading works',
    blocks: [
      p(
        'Each kernel is detected and classified. The share of each defect class by weight is computed and compared against the PNS/BAFS 290:2025 maximums. The sample receives the best grade for which every factor is within its limit.',
      ),
      {
        t: 'callout',
        tone: 'tip',
        title: 'Grading rule: strictest factor prevails',
        text: 'If broken grains qualify for Grade 1 but chalky grains only qualify for Grade 3, the sample is Grade 3 and chalky is the limiting factor.',
      },
    ],
  },
  {
    slug: 'quality-grades',
    section: 'Grading & Standards',
    title: 'Quality Grades & PNS Standards',
    blocks: [
      p('Milled rice is classified into Premium, Grades 1 to 5, and Off-Grade. The table below lists the maximum percentage by weight allowed for each grading factor.'),
      { t: 'callout', tone: 'tip', title: 'Grading Rule: Strictest Factor Prevails', text: 'The final grade is the lowest grade reached by any single factor.' },
      {
        t: 'callout',
        tone: 'warning',
        title: 'Foreign Matter & Paddy Contamination Limits',
        text: 'Foreign matter and paddy counts are reported separately and can disqualify a sample regardless of kernel factors.',
      },
      h2('Threshold comparison table'),
      { t: 'gradeTable' },
      p('Values are taken from PNS/BAFS 290:2025, Table 2. Update the thresholds in one place (src/lib/grading.ts) if the standard is revised.'),
    ],
  },
  {
    slug: 'defect-types',
    section: 'Grading & Standards',
    title: 'Defect types',
    blocks: [
      {
        t: 'list',
        items: [
          'Broken — kernel pieces shorter than ¾ of a whole kernel.',
          'Brewers — small broken pieces that pass through a 1.4 mm sieve.',
          'Chalky — kernels with an opaque, chalk-like area covering half or more of the grain.',
          'Discolored — kernels with a changed natural colour due to heat or fungal damage.',
          'Red — kernels with red bran layer covering a quarter or more of the surface.',
        ],
      },
    ],
  },
  {
    slug: 'edge-overview',
    section: 'Edge Client',
    title: 'Overview',
    blocks: [
      p(
        'The edge client runs on a Raspberry Pi with a white-LED camera and a NoIR camera. It captures image pairs, uploads them, reports heartbeats every 30 seconds and queues work while offline.',
      ),
    ],
  },
  {
    slug: 'installing',
    section: 'Edge Client',
    title: 'Installing on a Raspberry Pi',
    blocks: [
      p('Flash Raspberry Pi OS (64-bit), enable both camera interfaces, then install the client.'),
      { t: 'code', text: 'curl -fsSL https://example.com/install.sh | sh\nsudo systemctl enable --now grain-edge' },
    ],
  },
  {
    slug: 'first-time-setup',
    section: 'Edge Client',
    title: 'First-time setup',
    blocks: [p('On first boot the device shows a pairing code. Enter it in Devices → Add device to link the device to your organisation and region.')],
  },
  {
    slug: 'daily-operation',
    section: 'Edge Client',
    title: 'Daily operation',
    blocks: [p('Spread the sample on the tray, close the lid and press capture. Results appear in the dashboard within a few seconds.')],
  },
  {
    slug: 'configuration',
    section: 'Edge Client',
    title: 'Configuration & modes',
    blocks: [p('Configuration lives in /etc/grain-edge/config.toml. Modes: online (default), offline queueing and calibration.')],
  },
  {
    slug: 'troubleshooting',
    section: 'Edge Client',
    title: 'Updates & troubleshooting',
    blocks: [p('Updates install automatically at night. If a device shows Offline, check power and network, then review its event timeline in Devices.')],
  },
  {
    slug: 'developer-reference',
    section: 'Edge Client',
    title: 'Developer reference',
    blocks: [p('The edge client authenticates with an X-Device-ID header and posts image pairs to /edge/v1/sessions.')],
  },
  {
    slug: 'api',
    section: 'Technical Reference',
    title: 'API',
    blocks: [
      p('The dashboard talks to a REST API through the functions in src/api/index.ts. Planned endpoints:'),
      {
        t: 'code',
        text: 'GET  /api/scans?tab=&search=&device=&from=&to=\nGET  /api/scans/:id\nPOST /api/scans/:id/corrections\nPOST /api/scans/:id/override\nGET  /api/devices\nGET  /api/devices/:id/events\nGET  /api/analytics?from=&to=&station=&grades=\nGET  /api/suggestions\nPOST /api/suggestions\nPOST /api/test-grading',
      },
    ],
  },
  {
    slug: 'data-model',
    section: 'Technical Reference',
    title: 'Data model',
    blocks: [
      p(
        'Core entities: Device, Scan (with factor values, grade, detections), Correction, DeviceEvent and Suggestion. TypeScript definitions live in src/api/types.ts and mirror the planned database tables.',
      ),
    ],
  },
]

export const docIndex = (slug: string) => DOCS.findIndex((d) => d.slug === slug)
