# GrainVision — Web Dashboard

Rice quality analytics dashboard for the GrainVision Raspberry Pi grading device (PNS/BAFS 290:2025).
Built from the Figma frames in `screenshots/`. See [`docs/IMPLEMENTATION_PLAN.md`](docs/IMPLEMENTATION_PLAN.md) for the stack and plan.

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
```

Log in with **any email** and **any password of 8+ characters** (the demo user is a superadmin, so Test Grading is visible).

| Script | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Typecheck + production build (with PWA service worker) |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | TypeScript only |

**Testing on your phone:** run `npm run dev -- --host`, then open the printed network URL on a phone on the same Wi-Fi.
To test "Add to Home Screen", use `npm run build && npm run preview -- --host`.

## Pages

| Route | Figma frame |
|---|---|
| `/` | landing_page |
| `/about` | about_us |
| `/login` | login |
| `/register` | register, register2, register3 |
| `/results` | scan_dashboard + preview_drawer |
| `/scans/:id` | scan_details |
| `/devices` | devices_item |
| `/analytics` | dashboard_analytics (+ filter / add-chart panels) |
| `/test-grading` | test-grading-for-superadmin |
| `/suggestions` | suggestion-dashboard |
| `/docs`, `/docs/:slug` | landingpage_docs, documentation |

## Where things live

```
src/
  api/          ← the ONLY place that talks to the backend (mock data today)
  mocks/        ← seed data (devices, scans, events, suggestions)
  lib/grading.ts← PNS thresholds + "strictest factor prevails" grading rule
  lib/brand.ts  ← brand name / tagline placeholders
  styles.css    ← design tokens (colours, fonts, light/dark)
  components/   ← UI primitives, layout (sidebar, top bar, mobile tab bar), grade badges
  features/     ← one folder per page
```

## Connecting a real backend

Every page calls functions in `src/api/index.ts`. Replace each function body with a `fetch` to the FastAPI service; the function signatures and types in `src/api/types.ts` stay the same, so no page code changes.

## Mobile

- Every page is responsive down to 360 px: the sidebar becomes a drawer plus a bottom tab bar, tables become card lists, and side panels become bottom sheets.
- It is an installable PWA (manifest + service worker + icons).
- Test Grading's upload boxes can open the phone camera directly.

## Placeholders still to replace

- Logo: `public/favicon-light.svg` / `favicon-dark.svg` are used for both the browser-tab icon and the in-app mark, switched with the theme. `public/icon-192.png` / `icon-512.png` (phone home screen) are rendered from the dark SVG — regenerate them if the logo changes. Brand name lives in `src/lib/brand.ts`.
- Photos in the Figma frames are drawn as SVG illustrations (`src/components/illustrations.tsx`), and scan images are generated (`src/components/GrainImage.tsx`) until the API serves real captures.
- Team, partner and contact content on the About page.

Map boundaries: [faeldon/philippines-json-maps](https://github.com/faeldon/philippines-json-maps) (PSA/NAMRIA data), simplified into `src/features/devices/phRegions.ts`.
