# CLAUDE.md — B Connect

Guidance for Claude Code (and other AI assistants) working in this repository.
Read this first; see AGENT.md for the step-by-step workflow and PROJECT_REPORT.md
for the full technical picture.

## What this is

B Connect is a blood-donation coordination web app for India (pilot stage).
Patients' families find compatible donors and send requests to a verified
partner hospital or blood bank; a partner coordinator arranges the match.
Safety and privacy come before features: donor contact details are never shown
in lists, and every privileged action is enforced by the database, not the UI.

## Commands

```bash
npm install               # Node 22+
npm run dev               # http://localhost:5173
npm run check             # REQUIRED before any commit: lint, tests, DB tests, build
npm run lint
npm run test:run          # Vitest: unit, component (jsdom), axe accessibility
npm run test:db           # migrations on in-memory Postgres (PGlite) + RLS/RPC tests
npm run test:all-in-one   # supabase_all_in_one.sql == migrations, + DB tests on it
npm run verify:migrations # structural rules for every migration file
npm run verify:vercel     # vercel.json: build, routing, caching, headers, CSP host
npm run build && npm run preview   # production build on http://localhost:4173
```

There is no TypeScript; ESLint is the static check.

## Architecture

- `src/main.jsx` → `src/App.jsx`: AuthContext provider (session, profile,
  requests, donors, notifications, dataStatus, realtimeStatus), Realtime
  subscription, location modal, lazy routes. Only the profile is awaited
  before first render; lists load in the background with per-list status.
- `src/pages/` route components (one per route, lazy-loaded).
- `src/components/` shared UI. `PageShell` = header, nav, emergency strip,
  footer, mobile bottom nav. `AuthCard` + `AuthFields` + `GoogleButton` =
  the sign-in/sign-up card. `DawnArt` paints the pointillist artwork on a
  canvas in 8 ms slices (see `src/lib/dawnArt.js`).
- `src/lib/` pure logic and integrations:
  - `supabaseClient.js` (client + password-recovery flag), `auth.js` (context),
  - `pilotApi.js` (RPCs and coordinator updates), `pilotWorkflow.js` (status labels),
  - `utils.js` (blood compatibility, IST formatting, `locateCity`, `friendlyError`,
    `safeStorage`, `PROFILE_COLUMNS`), `validation.js`, `locationData.js`,
  - `authProviders.js` (asks Supabase if Google sign-in is on), `routeTitles.js`,
    `staleBuild.js` (reload once onto a new deployment if a page chunk is gone).
- `src/data/` static content (partner hospitals list, Tamil/English quotes).
- `supabase/migrations/` the only schema source of truth (6 files, applied live).
  `supabase/supabase_all_in_one.sql` is the same final schema in one file.
  `supabase/legacy-sql/` is superseded — never run or extend it.
- `scripts/` DB test harness, migration verifier, all-in-one equivalence test,
  live smoke test (rolled back).
- `config/deployCheck.mjs` deployment checks shared by `vite.config.js` (on
  Vercel) and `scripts/verify-vercel.mjs`.
- `brand/` original logo art and video (not shipped). `public/` holds only the
  optimised logos, favicon and robots.txt.

Routes: `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`,
`/dashboard`, `/find-blood`, `/request-blood`, `/request/:id`, `/donor/:id`,
`/notifications`, `/profile`, `/settings`, `/coordinator`, `/partner-apply`,
`/privacy`, `/terms`, `/safety`; `/donors` → `/find-blood`,
`/requests` → `/dashboard#requests`. Signed-in-only routes use `ProtectedRoute`.

## Security rules (non-negotiable)

- The browser uses only the Supabase **anon** key. Never add a service-role key,
  password, token or `.env` file to the repo. `.env` is git-ignored.
- Every table has RLS. New browser data access needs an explicit policy **and**
  a column-level grant; never `grant all`, never `using (true)`.
- Never expose phone, email, address, date of birth, donation dates or medical
  notes in any list, search result or the `donor_directory` projection.
- Privileged writes (verification, coordinator roles, eligibility, matches,
  notifications, donation history) are server-side only.
- `SECURITY DEFINER` functions must `set search_path = public, pg_temp`, check
  `auth.uid()`, and revoke execute from `public, anon` (and from
  `authenticated` for trigger functions).
- Requests are created only via `create_pilot_request` (validation, 5/hour rate
  limit with advisory lock, idempotency key, consent in the same transaction).
- Workflow timestamps come from the database clock (`blood_requests_stamp_times`).
- Redirects after login must stay same-origin (`safeRedirect`).
- `vercel.json` CSP pins `connect-src` to the project's Supabase host; the
  Vercel build (`config/deployCheck.mjs`) fails if env vars are missing or differ.
  Deployment guide: `docs/DEPLOY-VERCEL.md`.

## Database change workflow

1. Add a new file `supabase/migrations/<14-digit timestamp>_<name>.sql`
   (re-runnable: `if not exists`, `create or replace`, guarded DO blocks).
2. Add its rules to `scripts/verify-migrations.mjs` (required/forbidden tokens).
3. Add behaviour checks to `scripts/test-db.mjs` (run as real `authenticated`
   users via `asUser`).
4. Update `supabase/supabase_all_in_one.sql` to the new final state —
   `npm run test:all-in-one` fails if the two schemas differ.
5. Apply to the live project only with the owner's approval, then run
   `scripts/live-smoke-test.sql` (it ends in ROLLBACK).

## Coding standards

- React function components and hooks; no class components. Keep components
  that are exported from a file components-only (react-refresh lint rule);
  put helpers and constants in `src/lib/` or `src/data/`.
- Tailwind utility classes. Design tokens live in `tailwind.config.js`:
  `red` (brand), `slate` (neutral greys), `paper`, `field`, `strip`, `footer`,
  fonts `sans` (Inter), `serif` (Source Serif 4), `tamil`. Screens `short`
  (≤760px tall) and `tiny` (≤680px tall) tighten layouts for laptops/phones.
- Never put the coral accent (`red-400`) behind small text — contrast.
- Dates and deadlines are India time: use `formatDateTime`, `todayInIndia`,
  `buildRequiredAt` (all IST), never raw `toLocaleString()`.
- Show errors with `friendlyError()`; never surface raw database errors.
- Accessible by default: real `<label>`s, `aria-invalid` + focus on the field
  in error, `role="alert"` for errors, `role="status"` for notices, every icon
  `aria-hidden` or labelled, visible focus rings, 44px touch targets.
- Async loaders must ignore results for a user who is no longer signed in.
- Keep the main bundle small: lazy-load pages; self-host fonts; no new
  runtime dependency without a clear need (check `npm audit` stays at 0).
- Comments explain *why*, not what. No `console.log` left in committed code
  (`console.warn`/`console.error` for real failures only).
- Author attribution lives in source header comments only and must never reach
  the built bundle (plain `/** */` comments, not `/*!`).

## Testing expectations

- Every bug fix gets a regression test; every new page gets an axe case in
  `src/test/a11y.test.jsx` (render signed out if the page redirects signed-in users,
  and do not use the `/login` route there — it is a placeholder in the helper).
- Mock `../lib/supabaseClient.js` (and `../lib/authProviders.js`) in component
  tests; never call the live project from tests.
- Database rules are tested in PGlite as real users, including the denied case.
- Before reporting work as done, run `npm run check` and look at the change in
  a browser at 375×667 and 1280×610.

## Things to avoid

- Do not run `supabase/legacy-sql/*`, edit applied migrations, or apply SQL to
  the live project without explicit approval.
- Do not create real accounts or requests on the live project while testing.
- Do not commit `dist/`, `node_modules/`, `.env*` (except `.env.example`),
  `.claude/settings.local.json` or files under `brand/` that are not originals.
- Do not force-push or rewrite history on `main`.

## Useful context

- Live Supabase project ref: `kkcwwbcmgvgmywsrvysj` (public identifier; keys are
  in the owner's `.env`/hosting settings, never in the repo).
- Google sign-in is off in Supabase until the owner adds a Google OAuth client;
  the UI explains this instead of failing.
- No verified partner is provisioned yet, so the request form shows a notice
  and stays disabled — this is expected.
