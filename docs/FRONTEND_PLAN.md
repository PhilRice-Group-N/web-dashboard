# Frontend plan — aligning web-dashboard with the backend and the concept proposal

Status: Phases 1–3 done (2026-12-06); Phase 4 next.

Sources:

- ADR-007 frontend–backend alignment (`documentation-and-architecture` PR #15). Frontend review submitted, all gates approved; S-1 pending adviser confirmation.
- The concept proposal: _GrainVision: A Dual-Spectrum RGB-NIR Early-Fusion Framework for Automated Rice Grain Chalkiness Quantification and NCT-Aligned Quality Classification_.
- The M1 identity contract `shared/contracts/m1-identity` (`GET /v1/auth/me` and fixtures).

## Decisions this plan follows

| Topic             | Decision                                                                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Headline result   | **Chalkiness first**: per-kernel `R_chalk = pixels(chalky ∩ grain) / pixels(grain)`; a kernel is chalky at `R_chalk ≥ 0.50`; sample = chalky % by count + mean `R_chalk` |
| PNS grade         | Shown as **"Estimated PNS grade"**, never as an official or weight-based grade                                                                                           |
| Defects shown     | The model's six classes (clear, chalky, discolored, paddy, red, foreign matter) plus **broken**, estimated from kernel length. **Brewers removed**                       |
| Grain corrections | Removed (AI runs are immutable)                                                                                                                                          |
| Suggestions       | Kept on mock data; later milestone                                                                                                                                       |
| Devices           | Status (online, last sync) + health (CPU, temperature); no event log or memory                                                                                           |
| Sign-up           | Public sign-up; an admin approves and assigns the role. Pending = `403 account_not_provisioned`                                                                          |
| Roles             | admin, researcher, operator, evaluator (no superadmin)                                                                                                                   |
| Regions           | **All Philippine regions**; a filter only, never an access restriction                                                                                                   |
| Google login      | Kept; enabled on hosted Supabase only after the approval flow works                                                                                                      |

## Phase 1 — Login and roles (start first; against the identity fixtures) — **done, branch `feat/auth-roles`**

1. Auth adapter: **Supabase** (when the project URL + publishable key are available) or **mock** that replays the contract fixtures, with a dev switch for active / pending / inactive / expired / server down.
2. Session states after `GET /v1/auth/me`: signed out → login; `200` → dashboard; `403 account_not_provisioned` → **Awaiting approval**; `403 account_inactive` → **Account deactivated**; `401` → one silent token refresh, then login with "Session expired"; `503` / network → retry screen.
3. Login: email/password + Google (OAuth redirect to a new `/auth/callback`).
4. Register wizard: after sign-up → "Check your email" → Awaiting approval.
5. Roles: replace `user` / `superadmin`. Sidebar and route access per role (Test Grading: admin, researcher, operator; evaluator: "tasks coming soon" page until #22). Region selector becomes a plain filter.
6. Profile: `display_name`, email from the Supabase session, role — read-only.
7. Tests: add Vitest; copy the `m1-identity` fixtures into the repo and test every session state against them.

## Phase 2 — Chalkiness-first results (mock data) — **done, branch `feat/chalkiness-results`**

1. Mock data model uses the backend names: per kernel `r_chalk`, class, length/width, mask; per run `count_chalky_pct`, `mean_r_chalk`, model configuration, processing time, registration residual.
2. **Results**: summary cards and table lead with chalky % and mean `R_chalk`; small "Est. PNS" badge; chalkiness-range filter.
3. **Scan detail**: chalkiness panel (chalky %, mean `R_chalk`, kernels ≥ 0.50); kernels coloured by `R_chalk`, **borderline 0.40–0.60 highlighted**; **threshold slider 0.40–0.60** (maps to `/v1/runs/{id}/sweep`); views **RGB / NIR / grain outlines / chalky regions**; registration quality and processing time; model configuration (A RGB, B NIR, C dual-branch, D early fusion) and method (end-to-end or two-stage); defect breakdown and Estimated PNS grade below.
4. **Per-kernel export** (JSON/CSV: dimensions, box, mask reference, chalkiness).
5. Remove grain corrections (UI, "Corrected" tab/filter, `src/api` function); scan detail is view-only.
6. `src/lib/grading.ts`: drop brewers; broken estimated from kernel length; label everything "estimated".
7. Preview drawer: same order as scan detail.

Notes from implementation:

- Broken = rice kernel shorter than **50%** of the sample's whole-kernel length (reference: 75th-percentile rice-kernel length). Confirmed by the team 2026-12-06.
- "Needs attention" = failed runs, chalky ≥ 10%, or RGB–NIR registration residual > 2 px.
- Landing demos, Docs defect list and the calculator presets were updated at the same time, since they render the same data (no brewers, R_chalk labels).
- **Live Test Grading (branch `feat/integration-phase-1`, Refs #22):** when `VITE_USE_MOCKS=false`, Test Grading uploads original RGB (and optional NIR) files via `POST /v1/sessions/{id}/pairs` (`multipart/form-data` with replay manifest and pure-JS SHA-256 fallback), enqueues `paradigm_1_end_to_end` runs via `POST /v1/runs` with `VITE_MODEL_ARTIFACT_ID` (demo arm A, RGB only) and a per-pair `idempotency_key` reused on retry, polls `GET /v1/runs/{id}` until sealed or failed (stopping on unmount), and links each finished pair to `/scans/<run_id>`. Demo mode runs the same pair/run flow against an in-memory store with the server's rules.
- **Live scan detail (branch `feat/integration-phase-2`, Refs #22):** when `VITE_USE_MOCKS=false`, `/scans/$id` loads a real `api-server` run (`GET /v1/runs/{id}`, manifest, paged `projection=full` kernels, image pair and session), renders authenticated RGB/NIR images with COCO RLE mask overlays on RGB only, reads `/sweep` for the threshold slider, downloads sealed `export.json`/`export.csv`, flags `genuine: false` QC reports as "Unverified QC", and excludes unmeasured (`r_chalk: null`) rice kernels from `chalkiness()`.
- **Live Results (branch `feat/integration-phase-3`, Closes #23, Phase 3):** when `VITE_USE_MOCKS=false`, `/results` cursor-pages `GET /v1/runs` (limit 25, "Load more") and fetches per-run `GET /v1/runs/{run_id}/summary` only for sealed succeeded rows (own query key per `run_id`, capped at 6 in flight); pending/failed/cancelled rows keep `PendingGrade` and the Est. PNS grade column shows "—" (computed on Scan detail). Device (from live `listDevices`), cultivar, status, `sample`/`session` URL params (with removable chips), and local-day ISO-8601 `from`/`to` bounds (inclusive start, exclusive next-day midnight) filter on the server and reset `after`; chalk band, "Needs attention" and search filter loaded runs only ("Filters the loaded runs"); the region filter is hidden. The summary band shows runs today (`100+` when `next_after` is set), live devices online, failed runs in the loaded list, and **Latest run** chalky % and mean `R_chalk` from the newest sealed run — cross-run KPI averages are deferred until pooling is decided (api-server#79 / OD-06). Scan detail reads `cultivar`, `sample_id`, `session_id` and `model_arm` from `RunStatus`, tolerates 403/404 from `GET /v1/sessions/{id}` (operator shown as "—"), and adds a per-run "Runs of this sample" card (`GET /v1/samples/{id}/summary`) linking to each scan and `/results?sample=<id>`. Demo mode is unchanged.
- **Live Devices (branch `feat/integration-phase-4`, Refs #23, Phase 4):** when `VITE_USE_MOCKS=false`, the Devices page and the sidebar's online count read `GET /v1/devices` (`src/api/devices.ts`). A device is online if the server saw it in the last 5 minutes (`ONLINE_WINDOW_MS`, from `last_seen_at`); retired devices get a "Retired" badge and filter. The server has no region or telemetry (api-server#70), so the region map and region filter are hidden and CPU/temperature show "—". Admins can register a device (display name, hardware profile, HAL mode) and retire one after a confirm step; credentials are listed read-only, enrolled with the api-server's `scripts/provision_device.py`, and revocation waits for CORS `DELETE` (api-server#53). The per-device recent scans stay demo data, labelled so, until runs can be filtered by device (api-server#77). Results, Analytics and the landing page's LiveFleet still show demo scans, so they use a separate demo device list (`listDemoDevices`, key `['devices', 'demo']`) until they move to real runs; demo mode is unchanged.
- **Live Evaluator Tasks (branch `feat/integration-phase-5`, Refs #24, Phase 5):** when `VITE_USE_MOCKS=false`, `/tasks` runs against `/v1/evaluator/*` (`src/api/evaluation.ts`, evaluator role only). Open assignments (`GET /v1/evaluator/assignments`, cursor-paged) are separated into rating and adjudication sections; opening a task loads `GET /v1/evaluator/tasks/{pair_id}/blinded` and authenticated RGB/NIR blobs (`GET /v1/evaluator/assets/{assignment_id}/{rgb|nir}`), draws numbered kernel outlines from `grain_mask_rle` via `cropMask`, and uses a bottom sheet for the kernel panel on phones (`< 640 px`). Rating submits one kernel at a time (`POST /v1/evaluator/submissions`), treats `409 submission_conflict` as already done, and sends `chalk_mask_status: "not_required"` (or `"cannot_judge"`) with `ANNOTATION_VERSION = "dashboard-provisional-1"` (no `chalk_mask_rle`/`grain_mask_rle` — chalk masks wait on protocol decision OD-18 / api-server#62). Adjudication reads blinded primary inputs (`GET /v1/evaluator/adjudications/{assignment_id}/{reference_kernel_id}`) and submits a Chalky/Not chalky decision with optional notes (`POST /v1/evaluator/adjudications`, no `reference_chalk_rle`). Writes blocked by the server's `409 evaluation_protocol_not_approved` gate (until `GV_EVALUATION_PROTOCOL_VERSION` is set in api-server#62) show a clear banner while keeping the open queue and blinded image viewer working. Demo mode runs the same rules against a seeded in-memory store.

## Phase 3 — Remaining pages and public content (mock data) — **done, branch `feat/pages-content`**

1. **Analytics**: chalkiness trend, `R_chalk` distribution, chalkiness by device and cultivar, **model comparison** (A–D, both methods); estimated PNS charts second.
2. **Devices**: status + health only; map shows **all regions**.
3. **Suggestions**: labelled "coming later".
4. **Landing**: hero animation labels show `R_chalk`; grade calculator without brewers and labelled "estimated"; footer wording "Aligned with NCT Chapter XVI and PNS/BAFS 290:2025 — image-based estimate"; stats strip region count.
5. **About**: prototype parts list per the proposal (slit hopper with vibration levelers, stepper-driven indexed belt conveyor, Pi NoIR camera with 850 nm filter, switched white/NIR LEDs, Raspberry Pi 5 with active cooling and touchscreen, light-tight acrylic enclosure); full names; "Powered by" PhilRice and CIT-U.
6. **Docs**: chalkiness method, `R_chalk`, threshold, estimate disclaimer.

## Phase 4 — Robustness — **done, branch `feat/robustness`**

- Loading, empty, error, unauthorized and pending states on every page (required by backend #16):
  - `describeError()` maps the api-server envelope to wording: offline, 401, 403, 404, 400/409/422, 503; shows the request ID.
  - `QueryError` on Results, Scan detail, Devices (list and per-device scans), Analytics (page, custom charts, editor preview) and Suggestions; Test Grading and Suggestions show submit errors.
  - Scan detail re-checks queued/processing runs every 5 s until they finish.
  - `RouteError` replaces a blank page when a loader or render fails; a stale deploy asks for a reload.
  - React Query retries network/5xx once and never retries 4xx.
- Code splitting: vendor chunks (react, tanstack, radix) cache across updates; the signed-in shell, charts and map load only where used. No chunk over 500 kB.
- Open contract gaps with the backend are tracked in web-dashboard issue #5.

## Users page (admin) — **done, branch `feat/users-page`**

- Built against api-server `main` (`/v1/users*` merged; `GET /v1/pending-accounts` merged in api-server#37, contract `m1-identity/0.3.0-proposed`).
- Pending sign-ups: list, Approve (display name + role → `POST /v1/users` Package L link). No deny (ADR7-4 Option A).
- All users: role/status filters, cursor paging, rename, change role, deactivate/reactivate with `expected_version`.
- Handles `version_conflict`, `last_admin`, `account_already_exists`, `identity_verification_failed`, `auth_provider_unavailable`; no self role change or self deactivation.
- All 61 m1-identity fixtures synced; user requests are replayed against them in tests.
- Next (Jones, web-dashboard #5): FE/QA run of sign-up → pending → approve → access against a local api-server, with a QA report in `documentation-and-architecture/qa/`.

## PR checks — **branch `chore/ci`**

- `.github/workflows/ci.yml`: Prettier check, type check, tests and production build on every pull request and push to `main` (Node 24).
- `.github/CODEOWNERS`: Pakibabes and Lyster-A, so the "code owner review" rule on `main` has owners.
- After merge: add `ci` as a required status check in the `protect-main` ruleset.

## Capture integration — **branch `feat/capture-integration`**

- Built against api-server `main` capture routes (provisional contract D7, `app/schemas/capture.py`): cultivars, samples, sessions.
- `VITE_USE_MOCKS=false` now sends sign-in, users, cultivars, samples and sessions to the api-server; results, devices, analytics and suggestions stay on demo data. The API pill lists both.
- Free-text "rice variety" replaced by cultivars (NSIC code, optional common name) on Results (filter, column, CSV), preview, scan detail, Devices and the Analytics breakdown. Demo cultivars are NSIC codes only until the AI team confirms the dataset's cultivars.
- Test Grading follows the backend's steps: sample (new or existing; cultivar required unless pilot) → capture session (`dataset_replay`, since uploads are saved images and there is no device registry yet) → image pairs → result. Image upload (#11) and runs (#13–#15) are still demo.
- The dashboard generates `sample_id` and `session_id`, so a retried request returns the saved record instead of a duplicate.
- Demo mode enforces the server's rules (unique NSIC code and sample code, cultivar required unless pilot, device required unless replay, cultivar mismatch, roles); requests and rules are covered by tests.
- Open questions for D7: dashboard uploads as `dataset_replay`; region on samples/sessions; operator names for non-admins; shared capture fixtures.

## Later — depends on backend work

| Work                                                                                 | Waits for                                                |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| Cross-run KPI averages on Results                                                    | api-server#79 / OD-06                                    |
| Analytics on real data                                                               | Backend aggregation endpoints                            |
| Test Grading multi-pair sample rollup and arm selector                               | api-server#71; model artifact listing                    |
| Device health (CPU, temperature) and region                                          | Deferred by api-server#70                                |
| Per-device recent scans; credential revocation                                       | api-server#77; api-server#53                             |
| Evaluator chalk-mask drawing and SOP annotation version; agreement / benchmarks      | OD-18 / api-server#62 (`GV_EVALUATION_PROTOCOL_VERSION`); benchmarks #23 |

## Tracking

- Backend issues to draft: Suggestions; Device health.
- web-dashboard issues to draft: one per phase above.
- `main` is protected: work goes through branches and pull requests with one approval.
