# CLAUDE.md — B Connect

Guidance for Claude Code (and other AI assistants) working in this repository.
Read this first; see AGENT.md for the step-by-step workflow and PROJECT_REPORT.md
for the full technical picture.

## What this is

B Connect is a blood-donation web app for India (pilot stage). A member finds
compatible donors and sends a request **directly to a donor** (person to
person; hospital approval was removed by the owner on 2026-11-25). The donor
accepts or declines; after acceptance both see each other's name, phone, email
(and address only if that person allows it) and can chat. The donation itself
happens at a licensed blood bank or hospital. Safety and privacy come before
features: contact details are never shown in lists, and every privileged
action is enforced by the database, not the UI.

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
  `GoogleButton` = the sign-in card with artwork from `src/assets/auth/`
  (never downloaded on phones; `scripts/generate_auth_art.py` remakes it).
- `src/lib/` pure logic and integrations:
  - `supabaseClient.js` (client + password-recovery flag), `auth.js` (context),
  - `p2pApi.js` (person-to-person requests, contacts, chat, blocks, reports,
    `groupByPerson` for the chat-style notifications), `pilotApi.js`
    (`newIdempotencyKey`, `markNotificationsRead`),
  - `utils.js` (blood compatibility, IST, `locateCity`, `friendlyError`, `safeStorage`,
    `PROFILE_COLUMNS`), `profileApi.js`, `validation.js`, `locationData.js`,
  - `authProviders.js` (asks Supabase if Google sign-in is on), `routeTitles.js`,
    `staleBuild.js` (reload once onto a new deployment if a page chunk is gone),
  - `i18n.js` (`useT()`; English text is the key, Tamil in `src/data/i18n/ta/`,
    loaded only when chosen), `accountApi.js` (data export, account deletion),
    `mfa.js` (authenticator-app two-step), `captcha.js` (Cloudflare Turnstile).
- `src/data/` static content (hospitals list, quotes, assistant content).
- AI assistant: `ChatBot.jsx` is a tiny launcher; `chat/ChatPanel.jsx` and its
  cards load only on first open. Chips, intents and safety (`chatAgent.js`) and
  the question flows (`chatFlows.js`) run locally; other typed questions go to
  `api/chatbot.js` (session; Gemini via `server/chatbotService.js`, key
  `GEMINI_API_KEY`, model `GEMINI_MODEL`; never `VITE_`). Daily limit in the DB
  (`consume_ai_quota`); SMS via `api/emergency-notify.js` + `claim_emergency_alert`.
  Never send phone/contact details in a request message or to the model.
- `supabase/migrations/` the only schema source of truth (16 files; 16 not yet live).
  Hospital tables unused. `supabase_all_in_one.sql` = same final schema in one
  file. `supabase/legacy-sql/` is superseded — never run or extend it.
- `scripts/` DB test harness, migration verifier, all-in-one equivalence test,
  translation checker, live smoke test (37 checks, rolled back).
- `e2e/` Playwright + `fakeSupabase.js`; `config/deployCheck.mjs` deploy checks.
- `brand/` original art (not shipped); `public/` only logos, favicon, robots.txt.

Routes: `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`,
`/complete-profile`, `/dashboard`, `/find-blood`, `/request-blood`, `/donor/:id`,
`/notifications`, `/messages/:personId` (requests, contacts and chat with one
person), `/profile`, `/settings`, `/privacy`, `/terms`, `/safety`; old addresses
redirect. Signed-in-only routes use `ProtectedRoute` (needs a real session).

## Security rules (non-negotiable)

- The browser uses only the Supabase **anon** key. Never add a service-role key,
  password, token or `.env` file to the repo. `.env` is git-ignored.
- Every table has RLS. New browser data access needs an explicit policy **and**
  a column-level grant; never `grant all`, never `using (true)`.
- Never expose phone, email, address, date of birth, donation dates or medical
  notes in any list or `donor_directory` (name, blood group, city only).
- Phone and address are stored encrypted (`phone_enc`/`address_enc`, pgcrypto AES-256,
  key `bconnect_contact_key` in Supabase Vault, never in the repo). The browser reads its
  own via `get_my_contact_details()` (`withContactDetails`); never select the plain columns.
- Privileged writes (verification, coordinator roles, eligibility, matches,
  notifications, donation history) are server-side only.
- `SECURITY DEFINER` functions must `set search_path = public, pg_temp`, check
  `auth.uid()`, and revoke execute from `public, anon` (and from
  `authenticated` for trigger functions).
- Person-to-person requests change only through SECURITY DEFINER RPCs:
  `send_donation_request` (listed donors only, no self, no duplicate open
  request, ≤30 waiting, ≤50 per 24 h, advisory lock, idempotency key),
  `respond_to_donation_request` (donor only, once), `cancel_donation_request`,
  `send_donation_message` (accepted requests only, ≤20/min),
  `set_user_block`, `report_user`. The browser has SELECT only on
  `donation_requests`, `donation_messages`, `user_blocks`, `abuse_reports`.
- Contact details come only from `get_donation_contacts(request_id)`: the
  OTHER person's details, for an ACCEPTED request, address only if their
  `share_address` is on, and only until 7 days after `needed_by` (chat too).
  A blocked person sees the same answer as for an unlisted donor.
  Never add phone/email/address to any list query.
- Alerts are written only by the database (`p2p_notify`), with `kind`
  (REQUEST, ACCEPTED, DECLINED, MESSAGE, GENERAL) and `actor_id`.
- Legacy coordinator checks use `is_active_coordinator()` (needs `aal2`).
- Accounts with an authenticator app get nothing from a password-only session:
  every user-data table has a restrictive `<table>_require_mfa` policy using
  `session_meets_mfa()`. A new user-data table needs the same policy.
- `export_my_data()` / `delete_my_account()` serve the DPDP Act rights; deletion
  waits while any request is open and never erases partner-reviewed history.
  Every user-callable SECURITY DEFINER RPC checks `session_meets_mfa()`.
- CAPTCHA (Turnstile) is on only when `VITE_TURNSTILE_SITE_KEY` is set; set it
  in Vercel before enabling CAPTCHA in Supabase Auth, or every sign-in fails.
  The CSP allows `challenges.cloudflare.com` for scripts and frames only.
- DB clock for workflow timestamps; same-origin redirects after login (`safeRedirect`).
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
- Do not force-push or rewrite history on `main`. Do not commit `dist/`, `node_modules/`, `.env*` (except `.env.example`),
  `.claude/settings.local.json` or files under `brand/` that are not originals.

## Useful context

- Live project `kkcwwbcmgvgmywsrvysj` (keys never in the repo). Google sign-in is on;
  incomplete profiles go to `/complete-profile`; `profile_is_complete()` gates the DB.

