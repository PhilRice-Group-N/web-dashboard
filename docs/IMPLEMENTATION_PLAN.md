# GrainVision Web Dashboard — Stack & Implementation Plan

Source of truth for the UI: the high-fidelity Figma frames exported to `screenshots/` (17 frames, 1920w).
Reference only (not copied): predecessor repo `PhilRice-CITU/web-dashboard`.

## 1. Stack

| Layer        | Choice                                                                 | Why                                                                           |
| ------------ | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Build        | **Vite 7 + React 19 + TypeScript**                                     | Fast dev server, no SSR needed for an authenticated dashboard                 |
| Routing      | **TanStack Router** (file-free, code-based routes)                     | Type-safe params/search (`/scans/$scanId`, filters in URL)                    |
| Server state | **TanStack Query**                                                     | Caching, loading/error states, polling for "real-time" until websockets exist |
| Client state | **Zustand** (persisted)                                                | Theme, sidebar, region filter, analytics chart layout                         |
| Styling      | **Tailwind CSS 4** with CSS-variable design tokens                     | 1:1 mapping to Figma colours; light/dark via one class                        |
| Primitives   | **Radix UI** (dialog/sheet, dropdown, tabs, select, tooltip)           | Accessible drawers and menus that we skin ourselves                           |
| Charts       | **Recharts**                                                           | Stacked bars, multi-line, area, donut, grouped bars from the designs          |
| Map          | **react-simple-maps** + Philippines region GeoJSON                     | Lightweight static region map (no tile server)                                |
| Forms        | **react-hook-form + Zod**                                              | Login, 3-step register, suggestions, test-grading                             |
| Icons        | **lucide-react**                                                       | Matches the thin-line icons in the frames                                     |
| Docs         | Typed React content pages (MDX later if needed)                        | Keeps dependencies small                                                      |
| Mobile       | **Responsive layouts + PWA** (`vite-plugin-pwa`)                       | Installable on phones, works offline for the shell                            |
| Testing      | **Vitest** (logic) + **Playwright** (smoke, desktop + mobile viewport) |                                                                               |
| Quality      | ESLint + Prettier                                                      |                                                                               |

### Backend (phase 2 — not built in this pass)

**FastAPI (Python)** + **Supabase** (Postgres, Storage for grain images, Auth).
The Raspberry Pi edge client is Python, the YOLO/ONNX classifier is Python, so one language covers device → API → grading.
The frontend talks to the backend only through `src/api/` — today those functions return mock data with simulated latency; swapping to real `fetch` calls changes nothing in the pages.

### "Mobile-integrated" — what we deliver

1. **Every page is responsive** (≥360px). Sidebar becomes an off-canvas drawer, tables become stacked cards, side-by-side panels stack, filter/chart drawers become full-height bottom sheets.
2. **PWA**: manifest, icons, service worker — users can "Add to Home Screen" and launch it like an app.
3. **API-first**: the same REST API will serve a future native app (Expo/React Native) without changes.

## 2. Design tokens (from the frames)

| Token       | Light                                                                                                        | Use                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| `--forest`  | `#1e3326`                                                                                                    | Sidebar, dark sections, footer       |
| `--primary` | `#4a6b4f`                                                                                                    | Primary buttons, active nav, Premium |
| `--cream`   | `#f4efe3`                                                                                                    | App background                       |
| `--card`    | `#fbf9f3`                                                                                                    | Cards / panels                       |
| `--sand`    | `#ece5d3`                                                                                                    | Muted fills, chips, progress tracks  |
| `--gold`    | `#c9a45c`                                                                                                    | Logo, accent, step chips             |
| `--danger`  | `#b4533f`                                                                                                    | Off-grade, errors, failed            |
| Grade ramp  | Premium `#3f6b4a` → G1 `#5f8a5f` → G2 `#93ad78` → G3 `#c9a45c` → G4 `#b87b45` → G5 `#93503b` → Off `#7a3b32` | Badges and charts                    |

Fonts: **Fraunces** (display serif headings) + **Inter** (UI text). Dark theme inverts cream→deep forest.

## 3. Routes / screens

| Route                  | Frame(s)                                   | Notes                                                                                |
| ---------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------ |
| `/`                    | landing_page                               | Announcement bar, hero, how-it-works, grade ladder, live fleet, stats, footer        |
| `/about`               | about_us                                   |                                                                                      |
| `/login`               | login                                      | Google button + email/password                                                       |
| `/register`            | register, register2, register3             | 3-step wizard, password strength meter                                               |
| `/results`             | scan_dashboard, preview_drawer             | KPI strip, tabs, filters, table → preview drawer                                     |
| `/scans/$scanId`       | scan_details                               | Annotated image w/ bboxes, factor breakdown, PNS thresholds, corrections             |
| `/devices`             | devices_item                               | KPIs, PH region map, filters, device cards, device detail (telemetry, donut, events) |
| `/analytics`           | dashboard_analytics, *_filter, *_add-chart | 6 chart cards, filter sheet, add/edit chart sheet with live preview                  |
| `/test-grading`        | test-grading                               | Stepper, session form, image-pair upload, result panel (superadmin)                  |
| `/suggestions`         | suggestion-dashboard                       | Form + feed + empty state                                                            |
| `/docs`, `/docs/$slug` | landingpage_docs, documentation            | Sidebar nav, TOC, callouts, PNS table, pager                                         |

## 4. Folder structure

```
src/
  main.tsx, router.tsx, styles.css
  api/            mock-backed API functions + types (swap for fetch later)
  mocks/          seed data (scans, devices, events, analytics)
  lib/            utils, grading (PNS thresholds), format
  store/          zustand (theme, ui, auth, analytics layout)
  components/
    ui/           Button, Card, Badge, Input, Sheet, Tabs, Select, ...
    layout/       AppShell, Sidebar, Topbar, PublicHeader, Footer
    grade/        GradeBadge, GradeLadder, FactorBar
  features/
    landing/ about/ auth/ results/ scans/ devices/ analytics/ test-grading/ suggestions/ docs/
```

## 5. Implementation phases

1. **Scaffold** — Vite, Tailwind tokens, fonts, router, query client, lint, PWA.
2. **Design system** — UI primitives, grade components, app shell (sidebar ↔ mobile drawer, topbar, theme toggle).
3. **Mock API** — typed models (`Scan`, `Device`, `DeviceEvent`, `Suggestion`, analytics series) and seed data.
4. **Public pages** — landing, about, login, register wizard.
5. **Results** — table/cards, tabs, search & filters, preview drawer, CSV export.
6. **Scan detail** — image viewer with bbox overlay & tabs, factor breakdown, thresholds, corrections + history.
7. **Devices** — map, filters, device cards, detail panel, telemetry rings, donut, events w/ empty/error states.
8. **Analytics** — KPI, presets, 6 charts, filter sheet, add/edit chart sheet (persisted layout).
9. **Test grading, Suggestions, Docs.**
10. **Mobile pass + verification** — check every route at 390px and 1440px, typecheck, build, smoke tests.

## 6. Out of scope for this pass

- Real backend, auth provider, websockets (mocked; auth is a local demo session).
- Real image upload/inference in Test Grading (returns a mock graded result).
- Brand name/logo — kept as `[Brand Name]` placeholder until decided (single constant in `src/lib/brand.ts`).
