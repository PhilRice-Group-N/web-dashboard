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

export const SECTIONS = ['Getting Started', 'Using the Dashboard', 'Chalkiness & Grading', 'Edge Device', 'Technical Reference'] as const

const p = (text: string): Block => ({ t: 'p', text })
const h2 = (text: string): Block => ({ t: 'h2', id: text.toLowerCase().replace(/[^a-z0-9]+/g, '-'), text })

export const DOCS: DocPage[] = [
  {
    slug: 'introduction',
    section: 'Getting Started',
    title: 'Introduction',
    badge: 'Chalkiness · NCT · PNS/BAFS 290:2025',
    blocks: [
      p(
        'GrainVision measures rice chalkiness kernel by kernel. A Raspberry Pi device captures each frame under white light and 850 nm near-infrared, a segmentation model outlines every kernel and its chalky region, and this dashboard shows the results: the chalky share of each sample, the chalky ratio of every kernel, and an estimated PNS grade.',
      ),
      h2('Explore'),
      {
        t: 'cards',
        items: [
          { title: 'Results', text: 'Every sample with its chalky %, mean R_chalk and estimated grade. Open one to inspect individual kernels.', to: 'results', icon: 'results' },
          { title: 'Devices', text: 'Status, last sync and health (CPU, temperature) of every device.', to: 'devices', icon: 'devices' },
          { title: 'Analytics', text: 'Chalkiness trends, R_chalk distribution, model comparison and estimated grades over time.', to: 'analytics', icon: 'analytics' },
          { title: 'Measuring chalkiness', text: 'How R_chalk is computed and when a kernel counts as chalky.', to: 'chalkiness', icon: 'grading' },
        ],
      },
      h2('What this guide covers'),
      p(
        'Getting Started explains accounts, roles and the main screens. Using the Dashboard walks through each page. Chalkiness & Grading documents how results are computed. Edge Device describes the capture hardware. Technical Reference points to the API and data model.',
      ),
      {
        t: 'callout',
        tone: 'warning',
        title: 'An estimate, not an official grade',
        text: 'PNS/BAFS 290:2025 and the NCT procedure measure defects by weight. GrainVision measures images, so its percentages are by kernel count and its PNS grade is an estimate for research and screening. Official grading still requires an accredited inspector.',
      },
    ],
  },
  {
    slug: 'dashboard-overview',
    section: 'Getting Started',
    title: 'Dashboard overview',
    blocks: [
      p(
        'The dashboard is organised around a left navigation (a bottom tab bar on phones). Each page shares a top bar with global search (⌘K / Ctrl+K), a region filter and a theme toggle. What you see depends on your role.',
      ),
      {
        t: 'list',
        items: [
          'Results — the feed of measured samples.',
          'Devices — fleet directory with status and health per device.',
          'Analytics — chalkiness and estimated-grade charts, model comparison and exports.',
          'Test Grading — upload image pairs and analyse them without a device.',
          'Evaluation tasks — blind kernel assessments for evaluators.',
          'Suggestions — share ideas with the team (coming later).',
        ],
      },
    ],
  },
  {
    slug: 'first-login-and-roles',
    section: 'Getting Started',
    title: 'Accounts & roles',
    blocks: [
      h2('Signing up'),
      p(
        'Anyone can create an account with email and password or with Google. A new account waits for approval: you will see an “Awaiting approval” screen until an administrator approves it and assigns your role. You never choose your own role.',
      ),
      h2('Roles'),
      {
        t: 'list',
        items: [
          'Admin — everything below, plus approving accounts and managing users and devices.',
          'Researcher — results, devices, analytics, exports and test grading.',
          'Operator — results, devices, analytics and test grading.',
          'Evaluator — only assigned blind evaluation tasks, without seeing the model’s answers.',
        ],
      },
      p('Regions are a filter for results and devices, not a restriction: every role that can see results sees all regions.'),
      h2('Approving and managing users (admins)'),
      {
        t: 'list',
        items: [
          'Open Users in the sidebar (under Admin). The number beside it is how many sign-ups are waiting.',
          'Pending sign-ups lists people who confirmed their email. Choose Approve, check the display name, pick a role and confirm. They can sign in straight away.',
          'There is no reject button yet. Leave a sign-up you don’t recognise in the list.',
          'All users lets you rename someone, change their role, or deactivate and reactivate them. Deactivated people see “Account deactivated”; their past results stay.',
          'You can’t change your own role or deactivate yourself, and GrainVision always keeps at least one active admin.',
          'If another admin changed the same person a moment earlier, your change is not applied: the list refreshes so you can check and try again.',
        ],
      },
    ],
  },
  {
    slug: 'results',
    section: 'Using the Dashboard',
    title: 'Results',
    blocks: [
      p(
        'Results lists every sample with its status, chalky %, mean R_chalk, estimated PNS grade, model, device, operator and capture time. Filter by device, chalkiness band (under 5%, 5–10%, 10% or more) and date range, or export the list as CSV.',
      ),
      p('“Needs attention” shows failed runs, samples that are 10% chalky or more, and runs whose RGB and NIR images were poorly aligned (registration error above 2 px).'),
      h2('Scan detail'),
      p(
        'Click a row for a preview, then “Open scan”. The detail page shows the image in four views (chalky regions, grain outlines, RGB, NIR), a threshold slider from 0.40 to 0.60 with its effect on the chalky %, the borderline kernels closest to the cut-off, kernel lengths, run details and the estimated grade. Tap any kernel to inspect it, and export every kernel as CSV or JSON.',
      ),
      p('Results are read-only: the model’s output is never edited. Human judgement is collected separately through blind evaluation tasks.'),
    ],
  },
  {
    slug: 'devices',
    section: 'Using the Dashboard',
    title: 'Devices',
    blocks: [
      p(
        'The fleet directory shows device counts, a map of the Philippine regions, filters and a card per device with its status, CPU load, temperature and last sync. Select a device to see its health and recent samples.',
      ),
      p('Devices work offline and sync when they can, so “last sync” can lag behind the time a sample was captured.'),
    ],
  },
  {
    slug: 'analytics',
    section: 'Using the Dashboard',
    title: 'Analytics',
    blocks: [
      p(
        'Analytics aggregates samples in the selected date range. The chalkiness section shows the chalky % and mean R_chalk over time, the R_chalk distribution of every kernel, a breakdown by rice variety, device or region, and a comparison of model configurations A–D and both methods. The estimated PNS section shows grade distribution, defect trends, limiting factors and foreign matter.',
      ),
      p('Use Filter range to change dates, station and grade focus. Add chart builds custom charts; save the view as a preset to reuse it.'),
      {
        t: 'callout',
        tone: 'tip',
        title: 'Model comparison',
        text: 'Until blind evaluation is available, the comparison shows what each model measured, not which one is right. Accuracy, sensitivity, specificity, F1 and Cohen’s κ against human evaluators will be added then.',
      },
    ],
  },
  {
    slug: 'test-grading',
    section: 'Using the Dashboard',
    title: 'Test Grading',
    blocks: [
      p(
        'Admins, researchers and operators can upload RGB and NIR image pairs to analyse them without a device. Results are stored like any other run, tagged with the session name.',
      ),
    ],
  },
  {
    slug: 'chalkiness',
    section: 'Chalkiness & Grading',
    title: 'Measuring chalkiness',
    blocks: [
      p(
        'The model segments each kernel and the chalky region inside it. For every rice kernel GrainVision computes the chalky ratio, R_chalk = chalky pixels inside the kernel ÷ kernel pixels.',
      ),
      {
        t: 'code',
        text: 'R_chalk = pixels(chalky mask ∩ grain mask) / pixels(grain mask)\nchalky kernel  ⇔  R_chalk ≥ 0.50\nchalky %       = chalky kernels / rice kernels × 100\nmean R_chalk   = average R_chalk over rice kernels',
      },
      p(
        'The 0.50 cut-off follows the NCT Chapter XVI criterion that half or more of the kernel looks chalky. Paddy and foreign matter are not rice kernels and are excluded from both numbers.',
      ),
      h2('Threshold sensitivity'),
      p(
        'Kernels with R_chalk between 0.40 and 0.60 are borderline: a small change in the cut-off decides whether they count. The scan detail page lets you move the cut-off across that range to see how much the result depends on it. Reported results always use 0.50.',
      ),
    ],
  },
  {
    slug: 'how-grading-works',
    section: 'Chalkiness & Grading',
    title: 'Estimated PNS grade',
    blocks: [
      p(
        'Alongside chalkiness, each sample gets an estimated PNS/BAFS 290:2025 grade from four factors: chalky, broken, discolored and red kernels, each as a percentage of rice kernels by count. Each factor qualifies for its own grade, and the sample gets the worst of them.',
      ),
      {
        t: 'callout',
        tone: 'tip',
        title: 'Strictest factor prevails',
        text: 'If broken kernels qualify for Grade 1 but chalky kernels only for Grade 3, the sample is Grade 3 and chalky is the limiting factor.',
      },
      {
        t: 'callout',
        tone: 'warning',
        title: 'Why it is only an estimate',
        text: 'The standard specifies limits by weight. Image-based counts can differ from weight-based results, brewers are not measured, and broken kernels are estimated from length.',
      },
    ],
  },
  {
    slug: 'quality-grades',
    section: 'Chalkiness & Grading',
    title: 'PNS grade limits',
    blocks: [
      p(
        'Milled rice is classified into Premium, Grades 1 to 5, and Off-Grade. The table lists the maximum percentage allowed per factor (by weight in the standard; applied to count-based estimates here).',
      ),
      h2('Threshold comparison table'),
      { t: 'gradeTable' },
      p('Values are taken from PNS/BAFS 290:2025, Table 2. Update them in one place (src/lib/grading.ts) if the standard is revised.'),
      {
        t: 'callout',
        tone: 'warning',
        title: 'Foreign matter & paddy',
        text: 'Foreign matter and paddy are counted and reported separately; they do not set the estimated grade.',
      },
    ],
  },
  {
    slug: 'defect-types',
    section: 'Chalkiness & Grading',
    title: 'Kernel classes & defects',
    blocks: [
      p('The model is trained on six classes: clear, chalky, discolored, paddy, red and foreign matter. The dashboard derives two more labels from measurements.'),
      {
        t: 'list',
        items: [
          'Chalky — a rice kernel whose R_chalk is 0.50 or more.',
          'Broken — estimated from length: a rice kernel shorter than half (50%) of the sample’s whole-kernel length.',
          'Discolored — kernels with a changed natural colour due to heat or fungal damage.',
          'Red — kernels with a red bran layer.',
          'Paddy and foreign matter — counted, but excluded from chalkiness and the estimated grade.',
          'Brewers — not measured.',
        ],
      },
    ],
  },
  {
    slug: 'edge-overview',
    section: 'Edge Device',
    title: 'Hardware overview',
    blocks: [
      p('The capture device is built around a Raspberry Pi 5 inside a light-tight acrylic enclosure.'),
      {
        t: 'list',
        items: [
          'A slit hopper with vibration levelers spreads the sample into a single layer.',
          'A stepper-driven belt conveyor moves kernels under the camera one frame at a time.',
          'One Pi NoIR camera with an 850 nm filter captures each frame under white light and again under NIR, with the LEDs switched between captures.',
          'The two images are aligned (ECC registration) into one 4-channel RGB-NIR image for the model.',
          'The Pi runs the model locally with active cooling and a touchscreen, works without internet, and syncs results to the dashboard when connected.',
        ],
      },
    ],
  },
  {
    slug: 'daily-operation',
    section: 'Edge Device',
    title: 'Operation',
    blocks: [
      p(
        'Start a session on the touchscreen, pour the sample into the hopper and start the run. The device shows the result when the last frame is processed and syncs it to the dashboard.',
      ),
      {
        t: 'callout',
        tone: 'tip',
        title: 'Being written',
        text: 'Installation, calibration and troubleshooting guides will be added by the edge-client team as the device firmware is finalised.',
      },
    ],
  },
  {
    slug: 'api',
    section: 'Technical Reference',
    title: 'API',
    blocks: [
      p(
        'The dashboard talks to the GrainVision API (FastAPI, api-server repository) through the functions in src/api/index.ts. Sign-in uses Supabase Auth; the API then answers GET /v1/auth/me with your profile and role. Endpoints for runs, kernels and devices are being built — the API’s own reference is served at /docs on the server.',
      ),
      {
        t: 'code',
        text: 'GET  /v1/health\nGET  /v1/auth/me\nGET  /v1/runs            (planned)\nGET  /v1/runs/{id}/kernels (planned)\nGET  /v1/runs/{id}/sweep   (planned)\nGET  /v1/devices         (planned)',
      },
    ],
  },
  {
    slug: 'data-model',
    section: 'Technical Reference',
    title: 'Data model',
    blocks: [
      p(
        'A run (scan) belongs to a device and covers all image pairs of one sample. It holds the chalky summary (chalky %, mean R_chalk), the estimated grade, the model configuration and method, processing time and registration error. Each kernel holds its class, R_chalk, length, width and mask. TypeScript definitions live in src/api/types.ts.',
      ),
    ],
  },
]

export const docIndex = (slug: string) => DOCS.findIndex((d) => d.slug === slug)
