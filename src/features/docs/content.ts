import { BROKEN_LENGTH_RATIO, CHALKY_THRESHOLD, SWEEP_MAX, SWEEP_MIN } from '@/lib/chalkiness'

export type Block =
  | { t: 'p'; text: string }
  | { t: 'h2'; id: string; text: string }
  | { t: 'list'; items: string[] }
  /** An ordered list. Only for things that really happen in sequence. */
  | { t: 'steps'; items: string[] }
  | { t: 'callout'; tone: 'tip' | 'warning'; title: string; text: string }
  | { t: 'table'; head: string[]; rows: string[][]; caption?: string }
  /** Links into the docs: "where to start" rows. */
  | { t: 'links'; items: { title: string; text: string; to: string }[] }
  /** Role × page matrix, rendered from PAGE_ACCESS. */
  | { t: 'roleAccess' }
  /** PNS/BAFS 290:2025 limits, rendered from THRESHOLDS. */
  | { t: 'gradeTable' }
  /** Interactive R_chalk threshold figure. */
  | { t: 'rchalk' }
  /** Interactive 3D model of the capture rig. */
  | { t: 'model' }
  | { t: 'code'; text: string }

export interface DocPage {
  slug: string
  title: string
  /** Shorter title for the sidebar, when the page title is long. */
  navTitle?: string
  section: Section
  /** One sentence under the title. */
  lede?: string
  blocks: Block[]
}

export const SECTIONS = ['Getting started', 'Using the dashboard', 'Chalkiness and grading', 'Capture device', 'For developers'] as const
export type Section = (typeof SECTIONS)[number]

export const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
const p = (text: string): Block => ({ t: 'p', text })
const h2 = (text: string): Block => ({ t: 'h2', id: slugify(text), text })
const list = (...items: string[]): Block => ({ t: 'list', items })
const steps = (...items: string[]): Block => ({ t: 'steps', items })

const cut = CHALKY_THRESHOLD.toFixed(2)
const lo = SWEEP_MIN.toFixed(2)
const hi = SWEEP_MAX.toFixed(2)
const brokenPct = Math.round(BROKEN_LENGTH_RATIO * 100)

export const DOCS: DocPage[] = [
  // ---------------------------------------------------------------- Getting started
  {
    slug: 'introduction',
    section: 'Getting started',
    title: 'GrainVision documentation',
    navTitle: 'Introduction',
    lede: 'How to read chalkiness results, run the dashboard, and what the numbers mean.',
    blocks: [
      p(
        'GrainVision measures rice chalkiness kernel by kernel. A Raspberry Pi device photographs each frame under white light and 850 nm near-infrared, a segmentation model outlines every kernel and its chalky region, and this dashboard shows the result: the chalky share of each sample, the chalky ratio of every kernel, and an estimated PNS grade.',
      ),
      h2('Start here'),
      {
        t: 'links',
        items: [
          { title: 'New to the dashboard', text: 'Sign up, wait for approval, and learn what your role can open.', to: 'first-login-and-roles' },
          { title: 'Reading a result', text: 'The results list, then one scan kernel by kernel.', to: 'results' },
          { title: 'How chalkiness is measured', text: `R_chalk, the ${cut} cut-off, and how sensitive a result is to it.`, to: 'chalkiness' },
          { title: 'Approving people (admins)', text: 'Pending sign-ups, roles and deactivation on the Users page.', to: 'first-login-and-roles' },
          { title: 'Evaluators', text: 'What the evaluation tasks page will hold.', to: 'evaluation-tasks' },
        ],
      },
      {
        t: 'callout',
        tone: 'warning',
        title: 'An estimate, not an official grade',
        text: 'PNS/BAFS 290:2025 and the NCT procedure measure defects by weight. GrainVision measures images, so its percentages are by kernel count and its PNS grade is an estimate for research and screening. Official grading still requires an accredited inspector.',
      },
      h2('Sample data for now'),
      p(
        'Sign-in, accounts and the Users page run against the GrainVision server. Results, devices, analytics and test grading still show sample data until their server endpoints are ready, so the numbers you see there are for trying the dashboard, not real measurements.',
      ),
    ],
  },
  {
    slug: 'dashboard-overview',
    section: 'Getting started',
    title: 'Dashboard overview',
    lede: 'Where things are, and what changes with your role.',
    blocks: [
      h2('Navigation'),
      p(
        'On a computer the pages are in the left sidebar. On a phone they move to a tab bar at the bottom: Results, Devices, Analytics and Suggestions, with the rest under More. You only see the pages your role can open.',
      ),
      list(
        'Results: every measured sample, and the scan detail for one sample.',
        'Devices: the fleet directory, with status and health per device.',
        'Analytics: chalkiness and estimated grade charts, model comparison and a report export.',
        'Test grading: a three-step upload of image pairs (sample data for now).',
        'Suggestions: ideas for the team (coming later).',
        'Evaluation tasks: the evaluator’s page (a placeholder for now).',
        'Users: approving sign-ups and managing people (admins only).',
      ),
      h2('Top bar'),
      p(
        'Every page has a theme toggle. If your role can open Results, the top bar also has search (⌘K on a Mac, Ctrl+K elsewhere) and a region filter. The region filter is hidden on narrow screens.',
      ),
      h2('Your account'),
      p('Open the menu under your name for Profile and Documentation, and to sign out. Profile shows your display name, email and role; only an admin can change them.'),
    ],
  },
  {
    slug: 'first-login-and-roles',
    section: 'Getting started',
    title: 'Accounts and roles',
    lede: 'Anyone can sign up. An admin decides what you can open.',
    blocks: [
      h2('Signing up'),
      steps(
        'Register with email and password, or with Google.',
        'If you used email, open the confirmation link we send you.',
        'You see “Awaiting approval” until an admin approves you.',
        'The admin checks your display name and assigns your role. You can sign in straight away. You never choose your own role.',
      ),
      h2('If you can’t get in'),
      list(
        'Awaiting approval: your account exists but no admin has approved it yet.',
        'Account deactivated: an admin turned your account off. Your past results stay.',
        'Can’t reach GrainVision: the server is down or your connection dropped. Choose Try again.',
        'If your session expires, you return to the login page with a notice. Sign in again to continue.',
      ),
      h2('Roles'),
      p(
        'Your role decides which pages you can open. Researchers and operators have the same access today. Regions are a filter, not a restriction: anyone who can see results sees every region.',
      ),
      { t: 'roleAccess' },
      p('Evaluators are blinded: they never see results, devices or analytics, so their judgement of a kernel is not influenced by the model’s answer.'),
      h2('Approving and managing people'),
      p('Admins open Users in the sidebar, under Admin. The number beside it is how many sign-ups are waiting.'),
      list(
        'Pending sign-ups lists people waiting for approval. Choose Approve, check the display name, pick a role and confirm.',
        'There is no reject button. Leave a sign-up you don’t recognise in the list.',
        'All users can be filtered by role and status. From there you can rename someone, change their role, or deactivate and reactivate them.',
        'You can’t change your own role or deactivate yourself, and GrainVision always keeps at least one active admin.',
        'If another admin changed the same person a moment earlier, your change is not applied. The list refreshes so you can check and try again.',
      ),
    ],
  },

  // ---------------------------------------------------------------- Using the dashboard
  {
    slug: 'results',
    section: 'Using the dashboard',
    title: 'Results',
    lede: 'Every measured sample, in one list.',
    blocks: [
      p('Four figures sit at the top: scans today, the average share of chalky kernels, the mean R_chalk, and how many devices are online.'),
      p('Each row shows a sample’s status, chalky %, mean R_chalk, estimated PNS grade, rice variety, model, device, operator and capture time. The list shows 15 rows per page.'),
      h2('Finding a sample'),
      list(
        'Search by text, or filter by device, chalky share (under 5%, 5 to 10%, 10% or more) and date range.',
        'Needs attention shows failed runs, samples that are 10% chalky or more, and runs whose RGB and NIR images were poorly aligned (registration error above 2 px).',
        'Export CSV downloads the list as it is filtered.',
      ),
      p('Select a row for a quick preview, then choose Open scan for the full detail.'),
    ],
  },
  {
    slug: 'scan-detail',
    section: 'Using the dashboard',
    title: 'Scan detail',
    lede: 'One sample, kernel by kernel.',
    blocks: [
      h2('The image'),
      p(
        'Switch between four views of the same frame: chalky regions, grain outlines, RGB and NIR. A sample is made of several image pairs; the strip under the image switches between them. Tap any kernel to see its class, R_chalk and size.',
      ),
      h2('Threshold sensitivity'),
      p(
        `The slider moves the chalky cut-off from ${lo} to ${hi} and shows how the chalky % would change. Below it are up to eight borderline kernels, closest to the cut-off first. The reported result always uses ${cut}.`,
      ),
      h2('Also on this page'),
      list(
        'Kernel lengths, with the cut-off used to call a kernel broken.',
        'Run details: model configuration and method, processing time and registration error.',
        'The estimated PNS grade, its limiting factor, and the grade limits for comparison.',
        'Export every kernel as CSV or JSON.',
      ),
      p('A scan that is still queued or processing refreshes every five seconds until it finishes.'),
      {
        t: 'callout',
        tone: 'tip',
        title: 'Results are read-only',
        text: 'The model’s output is never edited. Human judgement is collected separately, through blind evaluation tasks.',
      },
    ],
  },
  {
    slug: 'devices',
    section: 'Using the dashboard',
    title: 'Devices',
    lede: 'The fleet directory: where each device is and how it is doing.',
    blocks: [
      p('The page opens with the number of devices, how many are active, and today’s scans, then a map of the Philippine regions with a pin per device.'),
      list(
        'Search by name, or filter by region and status.',
        'Each device card shows its status, CPU load, temperature and last sync.',
        'Temperature is flagged at 70 °C, well before the Raspberry Pi 5 throttles at 85 °C. Check the cooling when it turns red.',
        'Select a device for its health and its recent scans.',
      ),
      p('Devices work offline and sync when they can, so the last sync can lag behind the time a sample was captured.'),
    ],
  },
  {
    slug: 'analytics',
    section: 'Using the dashboard',
    title: 'Analytics',
    lede: 'Trends across every graded sample in a date range.',
    blocks: [
      p(
        'Only samples that finished grading are counted. Four figures lead: samples in range, the average share of chalky kernels, the mean R_chalk and the most common limiting factor.',
      ),
      h2('Chalkiness'),
      list('Chalky % and mean R_chalk over time.', 'The R_chalk distribution of every kernel.', 'Chalkiness by cultivar, device or region.'),
      h2('Model comparison'),
      p(
        'One row per model configuration (A RGB only, B NIR only, C dual-branch, D early fusion) and method (end-to-end or two-stage): runs, chalky %, mean R_chalk and milliseconds per image pair.',
      ),
      {
        t: 'callout',
        tone: 'tip',
        title: 'What the comparison can tell you',
        text: 'Until blind evaluation is available, the comparison shows what each model measured, not which one is right. Accuracy, sensitivity, specificity, F1 and Cohen’s κ against human evaluators come later.',
      },
      h2('Estimated PNS'),
      p('Grade distribution, defect trends, limiting factors, and foreign matter with paddy.'),
      h2('Your own view'),
      list(
        'Filter range changes the dates, station and grade focus.',
        'Add chart builds a custom chart.',
        'Save the view as a preset, including your custom charts, and delete presets you no longer need.',
        'Export report downloads the figures as CSV.',
      ),
    ],
  },
  {
    slug: 'test-grading',
    section: 'Using the dashboard',
    title: 'Test grading',
    lede: 'Upload image pairs without running the device.',
    blocks: [
      p('Admins, researchers and operators can grade RGB and NIR image pairs without a device. Test Grading follows the same steps as a device capture:'),
      {
        t: 'list',
        items: [
          'Sample — register the physical sample (a unique sample code and its cultivar), or pick one registered before. Pilot samples, used for trial runs, may have no cultivar.',
          'Capture session — one sitting of capture for that sample. Uploads from the dashboard are saved images, so they use the dataset replay source.',
          'Image pairs — one white-light (RGB) image and its matching 850 nm NIR image per frame.',
          'Result — the chalkiness result and the estimated PNS grade.',
        ],
      },
      p(
        'Cultivars are identified by their NSIC code. Admins and researchers can add a missing cultivar from the cultivar picker; operators can pick from the list. Image upload and grading on the server are still being built, so for now the result shown is a demo result.',
      ),
      {
        t: 'callout',
        tone: 'warning',
        title: 'Sample data for now',
        text: 'Your images are not analysed yet. The result is a sample scan sized to the number of pairs you added, and it is gone when you reload the page. Real analysis arrives with the capture endpoints on the server.',
      },
    ],
  },
  {
    slug: 'evaluation-tasks',
    section: 'Using the dashboard',
    title: 'Evaluation tasks',
    lede: 'The evaluator’s only page.',
    blocks: [
      p(
        'Evaluators judge kernels without seeing the model’s answer, so their ratings can be compared with the model fairly. When a researcher assigns kernels to you, they will appear here.',
      ),
      { t: 'callout', tone: 'tip', title: 'Not built yet', text: 'For now the page always says “No tasks yet”. Assignments arrive once the server supports them.' },
    ],
  },
  {
    slug: 'suggestions',
    section: 'Using the dashboard',
    title: 'Suggestions',
    lede: 'Ideas for the team.',
    blocks: [p('Suggestions is a preview. What you post stays in this browser session only and is not sent to the team yet.')],
  },

  // ---------------------------------------------------------------- Chalkiness and grading
  {
    slug: 'chalkiness',
    section: 'Chalkiness and grading',
    title: 'Measuring chalkiness',
    lede: 'Every rice kernel gets a chalky ratio. Half or more makes it chalky.',
    blocks: [
      p(
        'The model outlines each kernel and the chalky region inside it. For every rice kernel GrainVision computes the chalky ratio, R_chalk: chalky pixels inside the kernel divided by kernel pixels.',
      ),
      {
        t: 'code',
        text: `R_chalk       = pixels(chalky mask ∩ grain mask) / pixels(grain mask)\nchalky kernel ⇔ R_chalk ≥ ${cut}\nchalky %      = chalky kernels / rice kernels × 100\nmean R_chalk  = average R_chalk over rice kernels`,
      },
      p(
        `The ${cut} cut-off follows the NCT Chapter XVI criterion that half or more of the kernel looks chalky. Paddy and foreign matter are not rice kernels, so they are left out of both numbers.`,
      ),
      h2('Threshold sensitivity'),
      p(
        `Kernels with R_chalk between ${lo} and ${hi} are borderline: a small change in the cut-off decides whether they count. Move the cut-off below to see it on twelve example kernels. Reported results always use ${cut}.`,
      ),
      { t: 'rchalk' },
    ],
  },
  {
    slug: 'how-grading-works',
    section: 'Chalkiness and grading',
    title: 'Estimated PNS grade',
    lede: 'Four factors, each graded on its own. The worst one sets the grade.',
    blocks: [
      p(
        'Alongside chalkiness, each sample gets an estimated PNS/BAFS 290:2025 grade from four factors: chalky, broken, discolored and red kernels, each as a percentage of rice kernels by count. Each factor qualifies for its own grade, and the sample gets the worst of them.',
      ),
      {
        t: 'callout',
        tone: 'tip',
        title: 'The strictest factor decides',
        text: 'If broken kernels qualify for Grade 1 but chalky kernels only for Grade 3, the sample is Grade 3 and chalky is the limiting factor.',
      },
      list(
        'When every factor qualifies for Premium, no limiting factor is shown.',
        'When two factors tie, the first in the order chalky, broken, discolored, red is named.',
        'A kernel that is both chalky and broken is labelled chalky, but counts towards both factors.',
      ),
      {
        t: 'callout',
        tone: 'warning',
        title: 'Why it is only an estimate',
        text: 'The standard sets its limits by weight. Counts from images can differ from weighed results, brewers are not measured, and broken kernels are estimated from length.',
      },
    ],
  },
  {
    slug: 'quality-grades',
    section: 'Chalkiness and grading',
    title: 'PNS grade limits',
    lede: 'Premium, Grades 1 to 5, and Off-Grade.',
    blocks: [
      p('The table lists the most each factor may reach for each grade. The standard sets these by weight; GrainVision applies them to its count-based estimates.'),
      { t: 'gradeTable' },
      p('Foreign matter and paddy are counted and reported separately. They do not set the estimated grade.'),
    ],
  },
  {
    slug: 'defect-types',
    section: 'Chalkiness and grading',
    title: 'Kernel classes',
    lede: 'Six classes from the model, plus two labels from measurement.',
    blocks: [
      p(
        'The model is trained on six classes: clear, chalky, discolored, paddy, red and foreign matter. Clear and chalky are both rice kernels; the dashboard tells them apart by R_chalk.',
      ),
      list(
        `Chalky: a rice kernel with R_chalk of ${cut} or more.`,
        `Broken: a rice kernel shorter than ${brokenPct}% of the sample’s whole-kernel length, taken as the 75th-percentile length of its rice kernels.`,
        'Discolored: a kernel whose natural colour has changed, for example from heat or fungal damage.',
        'Red: a kernel with a red bran layer.',
        'Paddy and foreign matter: counted, but left out of chalkiness and the estimated grade.',
      ),
      p('Brewers are not measured.'),
    ],
  },

  // ---------------------------------------------------------------- Capture device
  {
    slug: 'edge-overview',
    section: 'Capture device',
    title: 'Hardware',
    lede: 'A Raspberry Pi 5 rig that photographs every kernel twice.',
    blocks: [
      { t: 'model' },
      steps(
        'A slit hopper with vibration levelers spreads the sample into a single layer.',
        'A stepper-driven belt conveyor moves the kernels under the camera one frame at a time.',
        'One Pi NoIR camera with an 850 nm filter captures each frame under white light, then again under NIR, with the LEDs switched between captures.',
        'The two images are aligned (ECC registration) into one four-channel RGB-NIR image for the model.',
        'The Pi runs the model on the device, with active cooling and a touchscreen. It works without internet and syncs results when connected.',
      ),
      p('Everything sits in a light-tight acrylic enclosure, so every image is taken under the same light.'),
    ],
  },
  {
    slug: 'daily-operation',
    section: 'Capture device',
    title: 'Operation',
    lede: 'Running a sample on the device.',
    blocks: [
      p(
        'Start a session on the touchscreen, pour the sample into the hopper and start the run. The device shows the result when the last frame is processed, and syncs it to the dashboard.',
      ),
      {
        t: 'callout',
        tone: 'tip',
        title: 'Being written',
        text: 'Installation, calibration and troubleshooting guides will be added by the device team as the firmware is finalised.',
      },
    ],
  },

  // ---------------------------------------------------------------- For developers
  {
    slug: 'api',
    section: 'For developers',
    title: 'API',
    lede: 'What the dashboard calls on the GrainVision server today.',
    blocks: [
      p(
        'The server is a FastAPI app in the api-server repository; its own reference is served at /docs on the server. Sign-in uses Supabase Auth, then the dashboard asks GET /v1/auth/me for your profile and role.',
      ),
      h2('In use'),
      {
        t: 'table',
        head: ['Endpoint', 'Used for', 'Code'],
        rows: [
          ['GET /v1/health', 'Server status pill (development)', 'src/api/index.ts'],
          ['GET /v1/auth/me', 'Your profile, role and account state', 'src/auth/session.ts'],
          ['GET /v1/pending-accounts', 'Pending sign-ups', 'src/api/users.ts'],
          ['GET /v1/users', 'All users, with filters and paging', 'src/api/users.ts'],
          ['POST /v1/users', 'Approve a sign-up', 'src/api/users.ts'],
          ['PATCH /v1/users/{id}', 'Rename, change role, deactivate or reactivate', 'src/api/users.ts'],
        ],
      },
      h2('Planned'),
      p('Runs, kernels, threshold sweeps and devices wait on the server. Until then those pages read sample data from src/mocks/seed.ts.'),
      { t: 'code', text: 'GET /v1/runs\nGET /v1/runs/{id}/kernels\nGET /v1/runs/{id}/sweep\nGET /v1/devices' },
      h2('Errors'),
      p('Every error comes back in one shape. The dashboard shows the message and the request ID, so a problem can be traced on the server.'),
      { t: 'code', text: '{ "error": "version_conflict", "message": "…", "request_id": "…", "details": { … } }' },
      h2('Running locally'),
      list(
        'VITE_AUTH_MODE=real is the default; set VITE_AUTH_MODE=mock in dev for mock auth, and VITE_USE_MOCKS=false for the real server.',
        'In development, /v1 is proxied to VITE_API_PROXY_TARGET (http://127.0.0.1:8000 by default), so no CORS setup is needed.',
      ),
    ],
  },
  {
    slug: 'data-model',
    section: 'For developers',
    title: 'Data model',
    lede: 'A run holds one sample; a kernel is one grain in it.',
    blocks: [
      p('The TypeScript definitions live in src/api/types.ts. Run and kernel fields use the server’s names where the server has defined them.'),
      h2('Run'),
      {
        t: 'table',
        head: ['Field', 'What it holds'],
        rows: [
          ['status, deviceId, operator, region, capturedAt', 'Where, when and by whom the sample was run'],
          ['pairs, kernels', 'Number of image pairs, and every kernel found in them'],
          ['variety', 'Rice variety'],
          ['chalk', 'kernel_count, chalky_count, count_chalky_pct, mean_r_chalk, borderline_count and the threshold used'],
          ['factors, limitingFactor, grade', 'Estimated PNS factors and grade'],
          ['paddyCount, foreignCount', 'Counted, but outside chalkiness and grade'],
          ['model', 'Configuration (A to D), method and version'],
          ['processingMs, registrationPx', 'Processing time and RGB–NIR alignment error'],
        ],
      },
      h2('Kernel'),
      {
        t: 'table',
        head: ['Field', 'What it holds'],
        rows: [
          ['kernel, pair', 'Kernel number, and the image pair it was found in'],
          ['cls, confidence', 'rice, discolored, red, paddy or foreign, with the model’s confidence'],
          ['r_chalk', 'Chalky ratio, for rice kernels'],
          ['length_mm, width_mm', 'Size, used for the broken estimate'],
          ['x, y, w, h, angle', 'Position box within its image pair; the outline is drawn from it until real masks are served'],
        ],
      },
    ],
  },
]

export const docIndex = (slug: string) => DOCS.findIndex((d) => d.slug === slug)
