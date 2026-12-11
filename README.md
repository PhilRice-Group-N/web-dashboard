# GrainVision — Web Dashboard

Rice quality analytics dashboard for the GrainVision Raspberry Pi grading device (PNS/BAFS 290:2025).
Built from the Figma frames in `screenshots/`. See [`docs/IMPLEMENTATION_PLAN.md`](docs/IMPLEMENTATION_PLAN.md) for the stack and plan.

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
```

Without a Supabase project configured, sign-in runs in **demo mode**: use any email and any password of 8+ characters, and pick the account type on the login page (Admin, Researcher, Operator, Evaluator, or Awaiting approval / Deactivated / Session expired / Server unavailable). Pages still use mock data while the backend is in progress.

| Script              | What it does                                           |
| ------------------- | ------------------------------------------------------ |
| `npm run dev`       | Dev server with hot reload                             |
| `npm run build`     | Typecheck + production build (with PWA service worker) |
| `npm run preview`   | Serve the production build                             |
| `npm run typecheck` | TypeScript only                                        |
| `npm test`          | Unit and contract tests (Vitest)                       |

**Testing on your phone:** run `npm run dev -- --host`, then open the printed network URL on a phone on the same Wi-Fi.
To test "Add to Home Screen", use `npm run build && npm run preview -- --host`.

## Pages

| Route                  | Figma frame                                       |
| ---------------------- | ------------------------------------------------- |
| `/`                    | landing_page                                      |
| `/about`               | about_us                                          |
| `/login`               | login                                             |
| `/register`            | register, register2, register3                    |
| `/results`             | scan_dashboard + preview_drawer                   |
| `/scans/:id`           | scan_details                                      |
| `/devices`             | devices_item                                      |
| `/analytics`           | dashboard_analytics (+ filter / add-chart panels) |
| `/test-grading`        | test-grading-for-superadmin                       |
| `/suggestions`         | suggestion-dashboard                              |
| `/docs`, `/docs/:slug` | landingpage_docs, documentation                   |

## Where things live

```
src/
  api/          ← the ONLY place that talks to the backend (http.ts = client, index.ts = endpoints)
  mocks/        ← seed data (devices, scans, events, suggestions)
  lib/grading.ts← PNS thresholds + "strictest factor prevails" grading rule
  lib/brand.ts  ← brand name, tagline, contact email/phone, GitHub link
  styles.css    ← design tokens (colours, fonts, light/dark)
  components/   ← UI primitives, layout (sidebar, top bar, mobile tab bar), grade badges
  features/     ← one folder per page
```

## Backend (api-server)

The API is [`PhilRice-Group-N/api-server`](https://github.com/PhilRice-Group-N/api-server) (FastAPI). It is being built in phases; so far only `GET /v1/health` exists, so pages still use mock data.

- Every page calls functions in `src/api/index.ts`; the HTTP client is `src/api/http.ts` (bearer token, backend error envelope → `ApiError`). As endpoints land, replace a function's mock body with a `request()` call — signatures stay the same.
- Settings (copy `.env.example` to `.env.local` to override):

  | Variable                | Default                 | Meaning                                                              |
  | ----------------------- | ----------------------- | -------------------------------------------------------------------- |
  | `VITE_USE_MOCKS`        | `true`                  | `false` sends pages to the real API                                  |
  | `VITE_API_BASE_URL`     | empty                   | API origin for deployed builds; empty in dev                         |
  | `VITE_API_PROXY_TARGET` | `http://127.0.0.1:8000` | Where the dev server forwards `/v1/*` (no CORS setup needed locally) |

- Run the api-server locally (see its README), then `npm run dev`. The **API** pill in the top bar (dev only) shows Connected / Offline / Degraded, plus **MOCK** while mock data is on.
- A deployed dashboard's origin must be added to the server's `GV_CORS_ALLOWED_ORIGINS`.

## Sign-in and roles

- **Provider:** Supabase Auth (email/password and Google) when `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are set; otherwise demo mode (`src/auth/mockProvider.ts`).
- **Who you are** comes from the api-server: after sign-in the dashboard calls `GET /v1/auth/me` (contract `m1-identity`, ADR-007). `403 account_not_provisioned` → _Awaiting approval_, `403 account_inactive` → _Account deactivated_, `401` → one token refresh then _Session expired_, `503` → retry screen (`/account`).
- **Roles** (assigned by an admin, never by the user): admin, researcher and operator use the dashboard; evaluators only see _Evaluation tasks_ (blinded). Page access is in `src/auth/roles.ts`.
- **Contract fixtures** are copied byte-for-byte into `src/auth/__fixtures__/m1-identity/` (source commit in `SOURCE_COMMIT`); `npm test` checks them against `manifest.json` and runs every session case against them. To update, re-copy the files and manifest from `documentation-and-architecture/shared/contracts/m1-identity/`.

## Mobile

- Every page is responsive down to 360 px: the sidebar becomes a drawer plus a bottom tab bar, tables become card lists, and side panels become bottom sheets.
- It is an installable PWA (manifest + service worker + icons).
- Test Grading's upload boxes can open the phone camera directly.

## Branding and content

- **Logo:** `public/favicon-light.svg` / `favicon-dark.svg` are used for both the browser-tab icon and the in-app mark, switched with the theme. `public/icon-192.png` / `icon-512.png` (phone home screen) are rendered from the dark SVG — regenerate them if the logo changes.
- **Team:** names, roles, photos and emails live in `src/features/landing/about/team.ts`; photos in `public/team/`, the group photo is `public/team/whole_team.jpg`, the prototype render is `public/about/prototype.jpg`.

### Still to replace

- About page **Collaborators** cards (adviser / collaborator names) — `src/features/landing/AboutPage.tsx`.
- Contact **phone number** — `src/lib/brand.ts`.
- **Privacy Policy** and **Terms of Service** footer links (no pages yet).
- **Scan images** in the dashboard are generated (`src/components/GrainImage.tsx`) until the API serves real captures. The landing page uses a real prototype capture (`src/features/landing/sample.ts`) with illustrative results until the model's output is in.

Map boundaries: [faeldon/philippines-json-maps](https://github.com/faeldon/philippines-json-maps) (PSA/NAMRIA data), simplified into `src/features/devices/phRegions.ts`.
