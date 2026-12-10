# Sign-in and sign-up redesign — plan

> **Update (2026-12-10): direction changed to "Site theme".** The Lightbox design below was built, then replaced, because the auth pages should look like the rest of the site. What shipped instead:
>
> - The same `PublicHeader` (forest bar, theme toggle) as Docs and About.
> - The landing hero's sand background and `BotanicalPattern`, with the form on a standard `Card` (`rounded-xl`, cream surface).
> - Desktop only: a left intro column with an eyebrow and a Fraunces headline ("Welcome back." / "Join GrainVision.") above a forest panel. Sign in shows three product highlights; sign up shows the 3-step access track.
> - Sign in / Sign up switch at the top of the card; visible uppercase labels; green caps primary button; outlined Google button.
> - Kept from Lightbox: one-screen sign-up, first + last name, password checklist, the track on the "Check your email" and "Awaiting approval" screens, demo mode in a corner.
> - Removed: the `.lightbox` token overrides, the Geist Mono font, `KernelField`.
>
> The rest of this document is the original Lightbox plan, kept for the record.

Branch: `feat/auth-redesign` (from `main`). Status: implemented on this branch (2026-12-10).

## What we have now (and are replacing)

- Split screen: dark forest-green marketing panel on the left, cream rounded card on the right.
- Fraunces serif headlines, gold bullet dots and step chips, soft shadow card.
- Login: placeholder-only inputs ("Enter Your Email"), feature bullets, rice illustration.
- Sign-up: 3-step wizard (Account → Profile → Password) whose left panel changes with each step and shows the prototype parts list.

It reads as a generic SaaS auth template. The redesign drops all of it: no split screen, no forest panel, no serif, no rounded card, no wizard.

## Recommended direction: "Lightbox"

The rig photographs kernels on a backlit tray. The auth pages become that tray: a bright, flat, full-screen lightbox with rice kernels laid on it, and the form is the **sample label** placed on top.

### Layout

- One full-bleed screen, no columns. Background is a calm field of ~40 rice-kernel silhouettes (static SVG, generated once from a fixed seed so it never shifts).
- One kernel near the form is "measured": its chalky core is tinted gold with a thin leader line and a mono readout, e.g. `R_chalk 0.62 · chalky`. This is the only decoration and it says what the product does without a bullet list.
- The form sits on a sharp-cornered panel (2 px radius, 1 px ink border, no shadow), max 400 px wide, placed left-of-centre on desktop and full-width on phones (kernel field shrinks to a strip above it at ≤ 640 px).
- A thin header rule across the top: logo left, `Sign in / Sign up` text links right, and a mono timestamp (`2026-12-10 · 14:02 PHT`) like a capture log.

### Visual language

| Token | Now | Lightbox |
|---|---|---|
| Background | cream `#f4efe3` + forest panel | lightbox white `#f7f7f4` (dark: darkroom `#0d0f0e`, kernels backlit) |
| Ink | forest `#1e3326` | near-black `#141614` |
| Accent | gold everywhere | gold only for the measured chalky area and focus ring; primary button is solid ink |
| Headings | Fraunces serif | Geist 600, tight tracking (already loaded) |
| Metadata | none | Geist Mono for labels, readouts, step counters |
| Corners | `rounded-xl` | 2 px |
| Depth | soft shadows | hairline borders only |
| Motion | panel/card view transitions, step slides | one: label panel fades up 8 px on load (180 ms); kernel readout draws its leader line once. Both off under `prefers-reduced-motion` |

These are page-scoped variables on the auth layout root, so the dashboard theme is untouched.

### Sign in

- Title "Sign in" + one plain line: "Review chalkiness results from your GrainVision rig."
- **Visible labels** above inputs (mono, uppercase, 11 px), not placeholders. Fixes the current WCAG "placeholder-only label" issue.
- Email, password (show/hide kept), "Forgot password?" beside the password label.
- Primary button "Sign in" (ink, full width, 44 px), then "or", then "Continue with Google" (outlined, neutral — no gold fill). Google stays visible on both pages, even before hosted Supabase enables it.
- Session-expired notice and errors appear as a bordered strip directly above the button, `role="alert"`.
- Demo-account select (mock mode only) moves out of the form into a small "Demo mode" tab pinned bottom-right, so it stops looking like part of the real product.

### Sign up

Keep the name **"Sign up"** in headings, nav and links. The subtitle says up front that an administrator approves new accounts.

- **One screen, no wizard.** Fields: First name and Last name (side by side on desktop, stacked at ≤ 400 px), Email, Password. The wizard added two extra clicks for four fields.
- Password requirements shown as a live checklist under the field (8+ chars, upper/lower, number, symbol) instead of the 4-bar meter + label. Keep `passwordStrength()` for the rule.
- Under the button, a 3-stage track in mono: `① Request  ② Confirm email  ③ Admin approves & assigns role`. Stage 1 is filled. This replaces the "Inside the GrainVision prototype" panel.
- "Check your email" state: same panel, track advances to stage ② and the measured kernel readout changes to `awaiting confirmation`. Demo "simulate confirm" button stays (mock only).

### Account status and callback pages

`AccountStatusPage` (pending / inactive / unavailable) and `AuthCallbackPage` use the same layout. Pending shows the track at stage ③. They need no logic changes.

## Alternatives considered

1. **Instrument console** — dark full-screen with a scan viewport and reticle, form docked as a bottom sheet. Strong, but heavier to build and looks like the dashboard itself rather than an entrance.
2. **Editorial / brutalist** — what the `ui-ux-pro-max` design-system search returned (huge type, raw grid, EB Garamond, navy). Rejected: navy and Garamond are off-brand, and a second serif just repeats what we are leaving.

## Work items

1. `AuthLayout.tsx`: replace the split grid with the full-bleed lightbox layout; scoped CSS variables; drop `aside` prop; keep `GoogleButton`, `PasswordInput`, `Terms` (restyled) and the `auth-card` view-transition name.
2. New `KernelField.tsx` (seeded SVG field + measured kernel with a `readout` prop). Decorative: `aria-hidden`.
3. `LoginPage.tsx`: visible labels, new order, notice/error strip, demo tab. Auth logic unchanged.
4. `RegisterPage.tsx`: collapse wizard into one form (react-hook-form + zod like login), first/last name fields, requirement checklist, 3-stage track, sent state. Remove the step/view-transition code.
5. Delete `PrototypeParts.tsx` (only used by Register). `RiceMacro` stays: About still uses it.
6. `AccountStatusPage.tsx`, `AuthCallbackPage.tsx`: move to the new layout.
7. Checks: 360 px, 768 px, 1440 px; light and dark; keyboard-only pass; contrast ≥ 4.5:1 on mono labels; `npm run build`, `npm test`, `npx prettier --check src`.

## Rules carried over (from `ui-ux-pro-max`)

- Accessible authentication: allow paste and password managers, `autocomplete` on every field, Google as a non-cognitive option.
- Every input has a `<label>`; errors next to their field; loading state on submit.
- Touch targets ≥ 44 px; visible focus ring (gold, 2 px offset).
- SVG icons only (Lucide); reduced-motion respected.

## Decisions (2026-12-10)

- First and last name stay as **two fields**.
- Keep the name **"Sign up"**; no rename to "Request access".
- **Keep the Google button** visible on sign-in and sign-up.
