# GrainVision Backend — Stack & Implementation Plan

Status: **draft for team review** (rev. 2, after reading the predecessor repos).
Decisions marked ❓ are open (see §10).

## 1. What already exists (predecessor team, reference only)

| Repo                                       | What it is                                                                                                | Relevance to us                                                            |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `PhilRice-CITU/api-server`                 | FastAPI + Supabase. Edge ingest, server-side YOLO inference (two ONNX models), PNS grading, dashboard API | Our backend does the same job. Their **grading pipeline** is the hard part |
| `PhilRice-CITU/edge-client`                | Electron kiosk on the Pi. Talks to `/edge/v1/...` with an `X-Device-ID` header                            | The hardware we'll actually test with. Our API must speak its protocol     |
| `PhilRice-CITU/docs-and-architecture`      | `schema.sql`, grading-pipeline and metrics-contract docs                                                  | Reference for schema and grading rules                                     |
| `ai-vision-model`, `ai-training` (private) | Model training                                                                                            | Source of the `.onnx` model files                                          |

**What their pipeline does** (from `grading-pipeline.md`), so we know what we're replicating:

1. The Pi captures a **session**: one or more _batches_, each an image pair (white-LED + NoIR). It then submits all pairs in one upload.
2. The server runs **two YOLO segmentation models**: white-LED for discolored/red/foreign/paddy, and IR, which is authoritative for chalky. It merges their detections.
3. **Dimensional post-processing:** brewers means length and width are both < 1.4 mm. Broken means length < 75% of the mean clear-grain length. Pixels → mm come from a coin calibration.
4. Factor percentages are calculated **by weight**: grain area × a calibrated mass-per-mm² value. They aren't grain counts.
5. PNS Table 2 thresholds are applied, and the strictest factor wins. The thresholds are **identical to ours**.
6. Annotated and annotated-IR images are rendered on the server.

**Issues found in their code that we should not copy:**

- **Unauthenticated device uploads.** Edge endpoints only check that the `X-Device-ID` exists. A device secret is generated and hashed but never verified, and `/devices/provision` is public. Anyone who sees a device UUID (it's shown in the dashboard) can upload scans.
- **No heartbeat.** Telemetry columns exist, but nothing writes to them since MQTT was removed. "Last seen" is really just "last updated".
- **Factor percentages only in JSON.** They live in a `metrics` JSONB blob, so analytics has to load rows into Python to aggregate them.
- **Secrets committed to the public repos.** `edge-client` tracks a `.env`, and `api-server` only stopped tracking its `.env` on 2026-05-21, so the old one is still in git history. ⚠️ If we reuse their Supabase project, those keys must be **rotated** first.
- **Heavy dependencies.** `torch` and `ultralytics` are pulled in even though inference runs on `onnxruntime`. That's a large image for free hosting.

## 2. Approach

**Build our own API, compatible with the existing Pi.**

- **Edge protocol:** keep the `/edge/v1/...` contract byte-compatible (sessions → batches → submit, provision, claim, status). The current edge-client then works against our server just by changing its `API_BASE_URL`. Add device-secret verification behind a feature flag, because the kiosk doesn't send `X-Device-Secret` yet; that needs a one-line edge-client change.
- **Grading pipeline: written by us** (team decision: no reused code). Their docs are a reference for the _rules_ (PNS thresholds, brewers/broken definitions), not code to copy. Our own model is still being trained, so inference sits behind a small interface:
  - `Detector.predict(white_img, ir_img) -> list[Grain]`
  - `StubDetector` returns deterministic fake grains until the model exists, so ingest → grade → dashboard works end to end now.
  - `OnnxDetector` is added once the team's `.onnx` model is ready.
  - Everything after detection (mm measurement, broken/brewers rules, % by weight, PNS grade) is plain Python we can test today.
- **Everything else** — schema, dashboard API, auth, analytics, corrections, test grading — is ours, shaped by the frontend we've built.

## 3. Stack

| Layer          | Choice                                                                                | Notes                                                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API            | **FastAPI**, Python 3.12                                                              | Same as predecessor; OpenAPI docs at `/docs`                                                                                                              |
| Validation     | **Pydantic v2**, camelCase JSON out                                                   | Matches `src/api/types.ts`                                                                                                                                |
| Database       | **Postgres on Supabase**                                                              | Regions, users, devices, results…                                                                                                                         |
| DB access      | **SQLAlchemy 2 (async) + asyncpg**, **Alembic** migrations                            | They used the supabase-py table client. Real SQL gives us joins and aggregations, and versioned migrations replace "paste schema.sql into the SQL editor" |
| Auth (people)  | **Supabase Auth**; FastAPI verifies the JWT locally (JWKS / JWT secret)               | They made a network call to Supabase on every request                                                                                                     |
| Auth (devices) | `X-Device-ID` + `X-Device-Secret` (PBKDF2 hash, as they designed it but now enforced) | Provisioning requires a one-time code issued from the dashboard                                                                                           |
| Storage        | **Supabase Storage**: private `result-images` + `models` buckets                      | Same layout as theirs: `results/{id}/…`                                                                                                                   |
| Inference      | **onnxruntime + OpenCV (headless) + numpy** only                                      | Drop `torch` and `ultralytics`                                                                                                                            |
| Jobs           | FastAPI `BackgroundTasks` (as theirs), with retry and `failed` status                 | A queue only if load requires it                                                                                                                          |
| Tooling        | **uv**, **ruff**, **pytest** + httpx                                                  |                                                                                                                                                           |
| Local dev      | **Docker Compose** (Postgres) + Supabase cloud dev project for Auth/Storage           | Docker 29 and Python 3.13 are already on this machine                                                                                                     |
| Hosting        | ❓ Render/Fly/Railway (Docker), frontend on Vercel/Netlify                            | Inference needs ~1 GB RAM. Check free-tier limits                                                                                                         |

## 4. Repository layout

Monorepo: the frontend stays at the root and `backend/` is added.

```
backend/
  pyproject.toml  Dockerfile  .env.example  alembic/
  app/
    main.py  config.py  db.py
    auth/            user JWT + roles + region scoping; device-secret guard
    models/          SQLAlchemy tables
    schemas/         Pydantic (dashboard = camelCase, edge = snake_case as the Pi expects)
    routers/
      edge/          /edge/v1/... (Pi-compatible)
      dashboard/     /api/...     (our frontend)
      public/        /api/public/fleet-summary
    services/        ingest, grading orchestration, corrections, analytics, provisioning
    grading/         inference + PNS grading (vendored or ported, see §2)
  scripts/  seed.py  fake_device.py (speaks the edge protocol, no hardware needed)  download_models.py
  tests/
shared/pns_290_2025.json   thresholds read by both Python and the TS frontend
docker-compose.yml
```

## 5. Data model

Based on their `schema.sql`, with changes marked **(new)** or **(changed)**.

```
regions             id, name, code                         (seeded: 4 Visayas regions)
users               id = auth.users.id, first_name, last_name,
                    role [admin|superadmin], region_id     admin = region-scoped, superadmin = all
devices             id, display_name, status, region_id, mac_address,
                    device_secret_hash, secret_rotated_at,
                    last_heartbeat_at (new), cpu/memory/storage/temp/queue
device_provision_codes (new)  code_hash, region_id, expires_at, used_by_device
edge_sessions       id, device_id, mode [grade|train], operator_name, session_name,
                    rice_variety, status [capturing|submitted|failed], batches jsonb
results             id, device_id, session_id, operator_name, rice_variety, status
                    [pending|processing|graded|corrected|failed], grading_error, graded_at,
                    quality_grade, limiting_factor, total_grains, size_class,
                    broken, brewers, chalky, discolored, red (numeric, % by weight)  (changed: real columns)
                    foreign_count, paddy_count, grain_length_mm, model_version (new),
                    is_test (new), metrics jsonb (full report, kept for traceability)
result_grains (new) result_id, batch, grain_id, bbox, polygon?, visual_class, dimensional_class,
                    model_visual_class, model_dimensional_class, confidence, length_mm, width_mm, area_px
result_images       result_id, batch_number, camera_type [led|noir|annotated|annotated_ir], storage_path
result_corrections  result_id, corrected_by, payload, metrics_before, metrics_after
                    (changed: grain corrections only, no grade_override)
device_events       device_id, level [INFO|WARN|ERROR], message, meta (their retention rules kept)
suggestions         title, body, user_id
```

Why `result_grains` gets its own table (they kept a `perGrain` JSON array):

- Corrections update single rows.
- `model_*_class` is never overwritten, so **original model label vs human label** is always available. That's the fine-tuning dataset, and the reason we removed the grade override.

## 6. API

### Dashboard (`/api`, `Authorization: Bearer <supabase jwt>`, region-scoped for admins)

| Frontend function                      | Endpoint                                                                                                                                                 |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `listScans`                            | `GET /api/results?tab&search&deviceId&region&from&to&page&pageSize` → `{items,total}`                                                                    |
| `getResultsSummary`                    | `GET /api/results/summary?region`                                                                                                                        |
| `getScan`                              | `GET /api/results/{id}` (grains, per-batch signed image URLs, corrections)                                                                               |
| `saveCorrections`                      | `PATCH /api/results/{id}/grains` → regrade + re-render annotations                                                                                       |
| `listDevices` / events / scans         | `GET /api/devices`, `/api/devices/{id}/events`, `/api/devices/{id}/results`                                                                              |
| `getAnalytics` / `getMetricSeries`     | `GET /api/analytics`, `GET /api/analytics/series` (SQL aggregates)                                                                                       |
| `listSuggestions` / `createSuggestion` | `GET` / `POST /api/suggestions`                                                                                                                          |
| `submitTestGrading`                    | `POST /api/test-grading` (superadmin, multipart pairs → `is_test` result)                                                                                |
| profile                                | `GET` / `PATCH /api/me`                                                                                                                                  |
| regions                                | `GET /api/regions`                                                                                                                                       |
| device admin (new)                     | `POST /api/devices/provision-codes` (superadmin/admin of region), `POST /api/devices/{id}/rotate-secret`, `PATCH /api/devices/{id}` (status/maintenance) |
| training export (new)                  | `GET /api/admin/exports/grains?corrected=true` (superadmin)                                                                                              |

### Edge (`/edge/v1`, Pi-compatible)

`POST /sessions`, `GET/PATCH /sessions/{id}`, `POST /sessions/{id}/batches`, `POST /sessions/{id}/submit`,
`GET /devices/regions`, `POST /devices/provision`, `POST /devices/claim`, `GET /devices/{id}/status`,
`POST /devices/{id}/upload-training`. These are identical to theirs.

**New:** `POST /devices/{id}/heartbeat` (telemetry). Offline status is derived from `last_heartbeat_at`.

### Public

`GET /api/public/fleet-summary`: device counts, scans today and grade mix only. Feeds the landing page.

## 7. Frontend changes that come with it

The concepts we built mostly line up with theirs. These are the differences we need to absorb:

| Today (mock)                              | Real backend                                                                                                               |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Roles `user` / `superadmin`               | `admin` (sees only their region) / `superadmin`                                                                            |
| Regions hard-coded in `seed.ts`           | `GET /api/regions`                                                                                                         |
| One `label` per grain                     | `visualClass` (clear/chalky/discolored/red) **+** `dimensionalClass` (whole/broken/brewers). The corrections UI edits both |
| Grade keys `premium`, `g1`…               | API sends `"Premium"`, `"Grade no. 1"`…; the mapping lives in `src/api`                                                    |
| Factor % by grain count                   | % by weight (from the server, never recomputed in the browser)                                                             |
| Generated SVG grain images (`seed`)       | Signed URLs for `led`, `noir`, `annotated`, `annotated_ir` per batch; boxes from `result_grains` for click-to-correct      |
| Client-side pagination                    | Server pagination                                                                                                          |
| `getMetricSeries` computed in the browser | Server endpoint                                                                                                            |

`VITE_USE_MOCKS=true` keeps the mock API working, so frontend work never waits on the backend.

## 8. Phases

| #   | Phase                                                                                                                             | Done when                                             |
| --- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| B0  | Decisions (§10), Supabase dev project, model files obtained, `.env.example`                                                       | team agrees                                           |
| B1  | `backend/` skeleton: uv, FastAPI `/health`, ruff, pytest, Docker Compose Postgres, Dockerfile                                     | `docker compose up`, tests green                      |
| B2  | Schema (Alembic) + `seed.py` (regions, devices, sample results)                                                                   | dev DB mirrors today's mock data                      |
| B3  | Grading package + tests: golden images → expected grade; shared thresholds JSON with TS parity test                               | same grade as predecessor's pipeline on sample images |
| B4  | Auth: JWT verify, `users`, admin/superadmin + region scoping, `/api/me`; frontend login/register via Supabase                     | real sign-in, scoped data                             |
| B5  | Edge protocol: sessions/batches/submit, provision (with code), claim, status, heartbeat, secret check (flagged); `fake_device.py` | fake device → graded result visible in DB             |
| B6  | Dashboard read API + frontend swap: results, detail, images, devices, events, regions, suggestions                                | dashboard runs on real data                           |
| B7  | Corrections (both classes) → regrade + re-annotate; training export                                                               | corrections round-trip                                |
| B8  | Analytics + metric series (SQL)                                                                                                   | Analytics page on real data                           |
| B9  | Test grading (browser upload → same pipeline, `is_test`) + public fleet summary                                                   | both work end-to-end                                  |
| B10 | Deploy, CORS, upload limits, rate limits, logging; **real Pi test** with edge-client pointed at our API                           | hardware → dashboard, live                            |

## 9. Model contract (api-server ↔ the team's model repo)

How the predecessors did it (`ai-training`):

- Label in Roboflow.
- Train two **YOLO11n-seg** models in Colab notebooks:
  - **normal (white-LED):** 8 classes — broken, chalky, damaged, discolored, foreign, paddy, red, whole.
  - **IR:** 4 classes — broken, chalky, foreign, whole.
- Export to ONNX at 640 px. The API downloaded the `.onnx` files from a Supabase `models` bucket at deploy time.

Their earlier `ai-vision-model` repo was a first single-model prototype (9 classes, stub mode). It was later superseded.

To let our model team and the backend work independently, we agree on this contract up front:

- **Delivery:** each model ships as `model.onnx` plus a `model.json` manifest, for example:
  ```json
  { "name": "normal", "version": "2026.12.1", "camera": "led", "task": "segment", "imgsz": 640, "classes": ["broken", "chalky", "discolored", "foreign", "paddy", "red", "whole"] }
  ```
- **Loading:** the API loads models by manifest, so new class lists or versions need no code change. `results.model_version` records which model graded each scan.
- **Class mapping:** model classes map to the dashboard's two axes (§7):
  - **Appearance:** clear (from `whole`), chalky, discolored (absorbs `damaged`), red.
  - **Size:** whole, broken, brewers (the last decided by mm measurement, not the model).
  - **Diagnostics only:** foreign and paddy are counted but don't affect the grade.
- **Before the model exists:** `StubDetector` produces output in exactly this shape.
- **Calibration:** values per device (`px_per_mm` from a reference object, mass per mm²) live in the database, not in code. The rig's camera height is fixed and the background is black felt.

## 9b. Testing strategy

- Grading: golden tests on a few real sample image pairs with known expected output. We need samples from the team.
- Edge contract: tests that replay the exact requests the edge-client sends (copied from its hooks).
- Auth/scoping: an admin must never see another region's devices or results.
- `fake_device.py` for manual end-to-end runs without the Pi.

## 10. Decisions and open questions

Decided (2026-12-03):

- **Own code only.** The grading pipeline is written by us; predecessor repos are reference for rules and contracts.
- **Own model, not ready yet.** Use `StubDetector` until the team's `.onnx` model exists; no golden-image tests until real samples exist.
- **Own Supabase project.**
- **Open sign-up.** Anyone can register. Superadmin is assigned manually.

- **Own Pi client** (`edge-client`, written by the team). We don't need byte-compatibility with the predecessor's `/edge/v1`; the edge protocol can be designed cleanly (session → batches → submit, plus heartbeat), with the device secret required from day one.

Still open (❓):

1. ~~Hardware~~: decided, own edge-client.
2. **New sign-ups:** what does a new account see? Proposed: role `admin` scoped to the region they pick at registration.
3. **Repository:** separate `api-server` repo (recommended) or `backend/` in this repo?
4. **Hosting:** any school/partner requirement?
