# B Connect — improvement plan (items 6–10 of the 24 Nov 2026 review)

> **Done (24 Nov 2026).** Every item in this plan shipped; later work is listed in PROJECT_REPORT.md §13.

Work is done in this order, one step at a time. Each step ends with lint,
tests and the database tests passing before the next begins.

## Step 1 — Housekeeping (item 10)

- Runtime packages are already on the latest minor versions
  (supabase-js 2.119, React 19.3, lucide-react 1.78). Bring dev tools up to
  their latest compatible versions with `npm update` (no major upgrades).
- Split `src/App.jsx` (497 lines) without changing behaviour:
  - `src/lib/useAppData.js`: session, profile, lists, realtime alerts, sign-out.
  - `src/lib/useLocationSetting.js`: saved city and the location dialog.
  - `src/components/AppRoutes.jsx`: lazy pages and the route table.
  - `src/components/SplashScreen.jsx`: the start-up screen.
- Add an error boundary so a page crash shows a recovery screen, not a blank page.

## Step 2 — Account deletion and data export (item 7, DPDP Act 2023)

New migration `20261125100000_privacy_rights_and_mfa.sql`:

- `export_my_data()` returns, as JSON, everything the database holds about the
  signed-in user (profile, requests, consents, alerts, donation history,
  partner applications, memberships, released contacts, eligibility status).
- `delete_my_account()` erases the signed-in user. It refuses, with a clear
  message, while the user is an active coordinator, has a request still in
  progress, or appears in a partner's approved match record (those must be
  closed by the partner first, so live patient care is never broken).
- Both are `SECURITY DEFINER`, `search_path = public, pg_temp`, check
  `auth.uid()`, and are executable by `authenticated` only.

Settings page: "Your data" section with **Download my data** (a JSON file) and
**Delete my account** (type DELETE to confirm). Privacy Policy updated.

## Step 3 — Bot protection and coordinator two-step login (item 8)

- Cloudflare Turnstile CAPTCHA on sign-up, log-in and password reset, turned on
  only when `VITE_TURNSTILE_SITE_KEY` is set (Supabase checks the token once the
  owner adds the secret key under Auth → Bot and Abuse Protection). CSP allows
  `challenges.cloudflare.com` for scripts and frames.
- TOTP two-step verification (authenticator app):
  - Settings: set up (QR code + code check) and remove.
  - Log-in: asks for the 6-digit code when the account has it turned on.
  - Coordinator screen: requires it. The same migration makes every coordinator
    check in the database (policies, the status trigger, `coordinator_match_ready`)
    require an `aal2` session, so the rule holds even outside the app.

## Step 4 — Tamil interface (item 6)

- A small built-in translation layer (no new dependency): English text is the
  key, Tamil in `src/data/i18n/ta.js`; anything untranslated falls back to English.
- Language switch in the header and Settings, remembered on the device, sets
  `<html lang>` and the Tamil font.
- All pages, navigation, forms, errors and notices are translated. Legal pages
  keep the English text as the authoritative version, with a Tamil note.
- Translations should be reviewed by a native Tamil speaker before launch.
  Hindi can be added later as `src/data/i18n/hi.js`.

## Step 5 — End-to-end browser tests (item 9)

- Playwright (`@playwright/test`, dev only) against the production build.
- Supabase is never called: every request to a fake project URL is answered by
  test fixtures, so no real accounts or data are touched.
- Covers: home and navigation, protected-route redirect, log-in with and
  without two-step code, registration validation, password reset, the blood
  request flow, data export and the delete confirmation, the Tamil switch, and
  phone-size layout. Runs in CI as its own job.

## Step 6 — Finish

- Update CLAUDE.md, README, AGENT.md, PROJECT_REPORT.md, docs/OPERATIONS.md.
- `npm run check`, `npm run test:e2e`, browser review at 375×667 and 1280×610.
- Owner actions afterwards: apply the new migration to the live project
  (approval needed), create the Turnstile keys, then commit and push.
