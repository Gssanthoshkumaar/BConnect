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
npm run check:i18n        # every t('…') has Tamil; no unused Tamil entries
npm run test:e2e          # Playwright on the production build, fake Supabase
npm run test:db           # migrations on in-memory Postgres (PGlite) + RLS/RPC tests
npm run test:all-in-one   # supabase_all_in_one.sql == migrations, + DB tests on it
npm run verify:migrations # structural rules for every migration file
npm run verify:vercel     # vercel.json: build, routing, caching, headers, CSP host
npm run build && npm run preview   # production build on http://localhost:4173
```

There is no TypeScript; ESLint is the static check.

## Architecture

- `src/main.jsx` → `src/App.jsx`: LanguageProvider, AuthContext provider,
  ErrorBoundary (the one class component: React needs a class to catch
  render errors), two-step code gate, location modal. State lives in hooks:
  `src/lib/useAppData.js` (session, profile, lists, Realtime, sign-out; only
  the profile is awaited, nothing loads until a required 6-digit code is in)
  and `src/lib/useLocationSetting.js`. Routes: `src/components/AppRoutes.jsx`.
- `src/pages/` route components (one per route, lazy-loaded).
- `src/components/` shared UI. `PageShell` = header, nav, emergency strip,
  footer, icon-only mobile bottom nav. `AuthCard` + `AuthFields` +
  `GoogleButton` = the sign-in/sign-up card: pointillist artwork
  (`src/assets/auth/`, AVIF/WebP 1x/2x, never downloaded on phones; variants
  `login`, `register`, `recovery`) beside the form, on a soft neutral blend
  (no blurred copy of the art). `scripts/generate_auth_art.py` regenerates
  the art (Python, numpy + Pillow; dev only).
- `src/lib/` pure logic and integrations:
  - `supabaseClient.js` (client + password-recovery flag), `auth.js` (context),
  - `pilotApi.js` (RPCs and coordinator updates), `pilotWorkflow.js` (status labels),
  - `utils.js` (blood compatibility, IST formatting, `locateCity`, `friendlyError`,
    `safeStorage`, `PROFILE_COLUMNS`), `validation.js`, `locationData.js`,
  - `authProviders.js` (asks Supabase if Google sign-in is on), `routeTitles.js`,
    `staleBuild.js` (reload once onto a new deployment if a page chunk is gone),
  - `i18n.js` (`useT()`; English text is the key, Tamil in `src/data/i18n/ta/`,
    loaded only when chosen), `accountApi.js` (data export, account deletion),
    `mfa.js` (authenticator-app two-step), `captcha.js` (Cloudflare Turnstile).
- `src/data/` static content (partner hospitals list, Tamil/English quotes).
- `supabase/migrations/` the only schema source of truth (7 files; the 7th,
  `20261124150000_privacy_rights_and_mfa.sql`, awaits the owner's approval to apply).
  `supabase/supabase_all_in_one.sql` is the same final schema in one file.
  `supabase/legacy-sql/` is superseded — never run or extend it.
- `scripts/` DB test harness, migration verifier, all-in-one equivalence test,
  translation checker, live smoke test (28 checks, rolled back).
- `e2e/` Playwright tests and `fakeSupabase.js` (the fake backend they use).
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
- Every coordinator check goes through `is_active_coordinator()`, which also
  requires a two-step session (JWT `aal` = `aal2`). Never write a coordinator
  policy or function without it.
- Accounts with an authenticator app get nothing from a password-only session:
  every user-data table has a restrictive `<table>_require_mfa` policy using
  `session_meets_mfa()`. A new user-data table needs the same policy.
- `export_my_data()` / `delete_my_account()` serve the DPDP Act rights; deletion
  refuses while a request or match is in progress or the user is a coordinator,
  and never erases request history a partner has reviewed. Every SECURITY
  DEFINER RPC callable by users must also check `session_meets_mfa()`.
- CAPTCHA (Turnstile) is on only when `VITE_TURNSTILE_SITE_KEY` is set; set it
  in Vercel before enabling CAPTCHA in Supabase Auth, or every sign-in fails.
  The CSP allows `challenges.cloudflare.com` for scripts and frames only.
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

- React function components and hooks; no class components (except
  `ErrorBoundary`). Keep components
  that are exported from a file components-only (react-refresh lint rule);
  put helpers and constants in `src/lib/` or `src/data/`.
- Tailwind utility classes. Design tokens live in `tailwind.config.js`:
  `red` (brand), `slate` (neutral greys), `paper`, `field`, `strip`, `footer`,
  fonts `sans` (Inter), `serif` (Source Serif 4), `tamil`. Screens `short`
  (≤760px tall) and `tiny` (≤680px tall) tighten layouts for laptops/phones.
- Never put the coral accent (`red-400`) behind small text — contrast.
- Every user-visible string goes through `t()` from `useT()` — including
  aria-labels, alt text and messages from `src/lib` (translate at render, not
  when stored). Add the Tamil to the area's file in `src/data/i18n/ta/`; text
  that reaches `t()` through a variable goes in that file's `INDIRECT` list.
  Tamil should be reviewed by a native speaker before release.
- Always English, by the owner's choice: log-in, sign-up, password and
  two-step pages (wrapped in `<EnglishOnly>`), the header tagline and city
  picker, and the footer (marked `lang="en"`). Keep Tamil text short: one
  line for buttons, two or three for intros.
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

- Browser tests (`e2e/`) use `e2e/fakeSupabase.js`: the build points at a fake
  project URL and every call is answered locally — never the live project.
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
