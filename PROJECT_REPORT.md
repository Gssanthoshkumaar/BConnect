# B Connect — Project Report

**Version:** 0.1.0 (pilot) · **Report date:** 2026-11-24
**Live database:** Supabase project `kkcwwbcmgvgmywsrvysj` (PostgreSQL 17.12)

---

## 1. Overview and objectives

B Connect is a web application that helps people in India find blood donors
quickly and safely. It is built as a **coordinator-led pilot**: instead of
publishing donor phone numbers (which invites spam and misuse), requests go to
a **verified partner hospital or blood bank**, whose coordinators review the
request, confirm a donor's eligibility, and only then release contact details
to the two parties.

Objectives:

1. **Speed** — a family can see compatible donors and send a request in
   minutes, from any phone, on slow networks.
2. **Safety** — correct blood-group compatibility; medical eligibility is
   always confirmed by a partner, never by the app.
3. **Privacy** — donors opt in, appear under a pseudonym, and keep their
   contact details hidden until a match is approved; everyone can download or
   erase their own data (DPDP Act 2023).
4. **Accessibility** — usable by everyone in India: mobile-first, simple
   language, English and Tamil interface, screen-reader and keyboard friendly.
5. **Trust** — every privileged rule is enforced in the database, audited and
   tested; coordinators must use two-step verification.

B Connect is **not an emergency service**; the app points to 112/108 throughout.

## 2. Technology stack

| Layer | Technology | Version |
| --- | --- | --- |
| UI library | React | 19.3 |
| Routing | React Router (lazy routes) | 7.18 |
| Build tool | Vite | 6.4 |
| Styling | Tailwind CSS (custom design tokens) | 3.4 |
| Icons | lucide-react | 1.78 |
| Fonts | Inter Variable, Source Serif 4 Variable (self-hosted, Fontsource); system Tamil fonts | 5.x |
| Translations | Built-in layer (`src/lib/i18n.js`), no dependency | — |
| Backend-as-a-service | Supabase: Postgres, Auth (password, TOTP MFA, CAPTCHA), PostgREST, Realtime | supabase-js 2.119 |
| Database | PostgreSQL | 17.12 |
| Bot check (optional) | Cloudflare Turnstile | — |
| Unit/component tests | Vitest, Testing Library, jsdom | Vitest 4.1 |
| Accessibility tests | axe-core | 4.14 |
| Database tests | PGlite (in-memory Postgres 17) | 0.5.17 |
| Browser tests | Playwright | 1.65 |
| Linting | ESLint (react-hooks, react-refresh) | 9.39 |
| CI | GitHub Actions | Node 22 |
| Hosting target | Vercel (static SPA + headers) | — |

Runtime: Node.js ≥ 22 for development and CI. The shipped site is static
files. Runtime dependencies: 7 (React, React DOM, React Router, supabase-js,
lucide-react, two font packages); `npm audit`: 0 vulnerabilities.

## 3. System architecture

```
Browser (React SPA)
  ├─ LanguageProvider (English / தமிழ், saved on the device)
  ├─ AuthContext ← useAppData(): session, profile, requests, donors,
  │                notifications, Realtime, two-step gate
  ├─ ErrorBoundary (crash screen, resets on navigation)
  ├─ Pages (lazy) ── PageShell (header, nav, emergency strip, footer, bottom bar)
  ├─ supabase-js ──► Supabase Auth   (password, reset, TOTP two-step, OAuth, CAPTCHA)
  │              ──► PostgREST       (tables under RLS, 4 RPCs)
  │              ──► Realtime        (notifications INSERT for the signed-in user)
  ├─ Turnstile ───► challenges.cloudflare.com (only when a site key is set)
  └─ fetch ──────► OpenStreetMap Nominatim (reverse geocode city, optional)
Supabase Postgres
  ├─ 14 tables, RLS on all, column-level grants, 32 policies
  │  (21 access rules + 11 restrictive two-step rules)
  ├─ 16 functions (4 RPCs, 2 access helpers, 10 trigger/helper functions)
  └─ 8 triggers (directory sync, email binding, verification reset,
     transition guard, rate limit, timestamps, audit log, application cap)
Partner operations (server-side, service role): provisioning partners,
coordinators, eligibility reviews, match approvals, notifications.
```

### Folder structure

```
.
├─ src/
│  ├─ main.jsx, App.jsx, index.css
│  ├─ pages/          17 route components (Home, FindBlood, RequestBlood, Dashboard, …)
│  ├─ components/     PageShell, AuthCard, AppRoutes, ErrorBoundary, LanguageSwitch,
│  │                  TwoStepPrompt/Settings, YourDataSettings, CaptchaField, …
│  ├─ lib/            supabaseClient, useAppData, useLocationSetting, i18n, mfa,
│  │                  captcha, accountApi, pilotApi, utils, validation, …
│  ├─ data/           partner hospitals, quotes, i18n/ta (Tamil dictionary)
│  ├─ assets/auth/    sign-in artwork (AVIF/WebP, 1x/2x; login, register, recovery)
│  └─ test/           page, form, account, two-step, Tamil and accessibility tests
├─ e2e/               Playwright browser tests + fakeSupabase.js
├─ supabase/
│  ├─ migrations/     7 versioned migrations (source of truth)
│  ├─ supabase_all_in_one.sql   the final schema in one re-runnable script
│  └─ legacy-sql/     superseded hand-run helpers (do not run)
├─ scripts/           test-db.mjs, test-all-in-one.mjs, verify-migrations.mjs,
│                     verify-vercel.mjs, check-translations.mjs,
│                     live-smoke-test.sql, generate_auth_art.py
├─ public/            optimised logos (WebP/PNG), favicon, robots.txt
├─ brand/             original artwork and intro video (not shipped)
├─ docs/              deployment, operations, audits, plans, prompts
├─ config/            deployCheck.mjs (Vercel build guard, shared with checks)
├─ .github/workflows/ci.yml   quality job + browser-test job
├─ vercel.json, .vercelignore, playwright.config.js, vite.config.js
└─ CLAUDE.md, AGENT.md, PROJECT_REPORT.md, README.md
```

About 6,900 lines of application code (JS/JSX, excluding tests) and a
600-entry Tamil dictionary.

## 4. Front end

- **App shell** — `App.jsx` composes providers only: `LanguageProvider`,
  `AuthContext` (fed by `useAppData`), an `ErrorBoundary` that shows a
  recovery screen instead of a blank page, and the routes. `useAppData`
  restores the session, loads the profile (awaited) and three lists in the
  background (`dataStatus` per list), subscribes to Realtime, and ignores
  results for a user who has signed out. If the account has an authenticator
  app and the session has not entered its code, nothing loads: the
  "Enter Your Code" screen is shown instead of every page.
- **Navigation** — laptops: header (logo, tagline, city, language, Request
  blood, alerts bell, account menu), grey nav row, emergency strip, footer.
  Phones: a 56px header, a one-line emergency strip with just 112 and 108,
  an icon-only bottom bar with a raised Request button, and a footer with the
  links in a two-column grid. Every page sets its own tab title.
- **Pages** — Home (blood-group search), Find blood (compatibility counts,
  city and partner-reviewed filters, pages of 60), Request blood (IST
  deadline, verified partner, consent), Dashboard (requests and timeline),
  Notifications, Profile (directory opt-in, location), Settings (alerts,
  city, language, two-step verification, your data, help & safety),
  Coordinator workspace (requires two-step), Partner application, Legal pages
  (Privacy, Terms, Safety with blood-compatibility guide),
  Login/Register/Forgot/Reset (shared card), 404.
- **Sign-in card** — pointillist artwork (three paintings: login, register,
  recovery; AVIF/WebP at 1x and 2x, never downloaded on phones) beside the
  form, on a soft neutral blended background. Fits 360×640 to 1920×1080
  without scrolling.
- **Languages** — `t()` from `useT()` wraps every visible string; English text
  is the key, Tamil lives in `src/data/i18n/ta/` (common, auth, browse,
  account) and is downloaded only when chosen (about 20 KB gzipped).
  `npm run check:i18n` fails on missing or unused entries. By the owner's
  choice, the sign-in pages (`<EnglishOnly>`), the header tagline and city
  picker, the home badge and the footer stay in English. Tamil text is kept
  short (one line for buttons); a native-speaker review is pending.
- **Design system** — Tailwind tokens: brand red (`#DF1827`), neutral greys,
  paper/field colours for the sign-in card, Inter and Source Serif 4,
  `short`/`tiny` screens for short laptop and phone windows; Tamil gets taller
  lines and wrapping headings through `:lang(ta)` rules.
- **Performance** — route-level code splitting and vendor chunks. Main
  bundle 56.8 KB (18.4 KB gzipped); React 69 KB, Supabase 60 KB, Router 14 KB
  gzipped (cached separately); CSS 8.7 KB gzipped.

## 5. Back end and database (Supabase)

### Tables

| Table | Purpose | Browser access |
| --- | --- | --- |
| `profiles` | Each user's private profile (name, phone, blood group, DOB, city, availability) | Own row only; insert/update of safe columns |
| `donor_directory` | Pseudonymous projection of opted-in donors (no contact data) | Available donors + own entry; 8 safe columns |
| `blood_requests` | Emergency requests with status workflow | Requester + two-step-verified partner coordinators read; coordinators update workflow columns |
| `notifications` | In-app alerts | Own alerts; may mark read |
| `donation_history` | Donation records | Own records, read-only |
| `donation_requests` | Earlier direct-request model | Participants, read-only |
| `pilot_organizations` | Partner hospitals / blood banks | Verified partners, read-only |
| `organization_applications` | Applications to become a partner | Own applications; insert form fields only |
| `coordinator_memberships` | Which users coordinate which partner | Own memberships, read-only |
| `request_consents` | Consent captured with each request | Own consents, read-only |
| `donor_eligibility_reviews` | Partner eligibility decisions | None (server only) |
| `match_approvals` | Approved donor ↔ request matches | None (server only) |
| `contact_releases` | Phone numbers released after a match | The two parties, until expiry |
| `request_audit_log` | Append-only history of request changes | Requester and partner coordinators |

Every user-data table also has a restrictive `<table>_require_mfa` policy: an
account with a verified authenticator app gets no rows from a password-only
session.

### Functions and triggers

| Function | Kind | Role |
| --- | --- | --- |
| `create_pilot_request(...)` | RPC (authenticated) | Two-step check, validates every field, 5/hour limit, 10-minute duplicate check, idempotency key, writes consent + request atomically |
| `coordinator_match_ready(uuid)` | RPC (authenticated) | Tells a coordinator whether protected approvals exist |
| `export_my_data()` | RPC (authenticated) | Everything held about the user as JSON (never the other party's phone) |
| `delete_my_account()` | RPC (authenticated) | Erases the user; refuses while a request or match is in progress, the user is an active coordinator, or a partner has reviewed one of their requests (that history is kept) |
| `is_active_coordinator(uuid)` | Access helper | Active membership **and** a two-step (`aal2`) session |
| `session_meets_mfa()` | Access helper | False for a password-only session of an account with two-step |
| `is_valid_blood_group(text)` | Helper | The eight ABO/Rh groups |
| `sync_donor_directory_from_profile` | Trigger | Keeps the pseudonymous directory in sync |
| `bind_profile_email_to_identity` | Trigger | Profile email always comes from `auth.users` |
| `reset_verification_on_identity_change` | Trigger | Self-edited blood group/DOB loses partner verification |
| `enforce_blood_request_transition` | Trigger | Status workflow; only two-step coordinators; MATCHED needs eligibility + approval |
| `enforce_request_rate_limit` | Trigger | Rate limit re-checked under an advisory lock |
| `stamp_blood_request_times` | Trigger | Stage timestamps from the database clock |
| `audit_blood_request_change` | Trigger | Writes `request_audit_log` |
| `limit_pending_organization_applications` | Trigger | Max 3 pending applications, race-safe |
| `handle_new_user` | Optional hook | Not attached; never invents a blood group |

Request status workflow: `DRAFT → REVIEWED → MATCHED → CONFIRMED → FULFILLED`,
with `CANCELLED` possible from any non-final state (legacy `OPEN` → `REVIEWED`).

### Configuration

- Schema source: `supabase/migrations/` (7 files). Migrations 1–6 are applied
  live and recorded in `supabase_migrations.schema_migrations`;
  **migration 7 (`20261124150000_privacy_rights_and_mfa.sql`) awaits the
  owner's approval**. Single-file equivalent of all seven:
  `supabase/supabase_all_in_one.sql`.
- Realtime publication `supabase_realtime` includes `public.notifications`.
- Auth: email/password enabled; TOTP two-step available; Google provider
  disabled; CAPTCHA off until Turnstile keys are added; Site URL and
  redirects set to local development until a production domain exists.

## 6. API endpoints and integrations

| Integration | Endpoint / object | Used by |
| --- | --- | --- |
| Supabase Auth | `signUp`, `signInWithPassword`, `signInWithOAuth('google')`, `resetPasswordForEmail`, `updateUser`, `signOut` (CAPTCHA token added when enabled) | Register, Login, Forgot/Reset, account menu |
| Supabase Auth MFA | `mfa.enroll`, `mfa.challengeAndVerify`, `mfa.listFactors`, `mfa.unenroll`, `mfa.getAuthenticatorAssuranceLevel` | Two-step setup, code screen, coordinator gate |
| Supabase Auth settings | `GET /auth/v1/settings` (anon key) | Google button: is the provider on? |
| PostgREST tables | `profiles`, `donor_directory`, `blood_requests`, `notifications`, `pilot_organizations`, `organization_applications`, `coordinator_memberships` | Pages via supabase-js |
| PostgREST RPC | `create_pilot_request`, `coordinator_match_ready`, `export_my_data`, `delete_my_account` | Request form, coordinator workspace, Settings → Your data |
| Supabase Realtime | channel `user-notifications-<uid>`, `INSERT` on `notifications` filtered by `user_id` | Live alerts and badge |
| Cloudflare Turnstile | `challenges.cloudflare.com/turnstile/v0/api.js` (explicit render, interaction-only) | Log-in, sign-up, forgot password (only with a site key) |
| OpenStreetMap Nominatim | `GET /reverse?format=json&lat&lon&zoom=12` | Optional "use my city" (only the city name is kept, on the device) |

There is no custom backend server; privileged operations run server-side with
the service role (operator tooling, not part of this repository).

## 7. Authentication and authorisation

- **Authentication** — Supabase Auth with email + password (8+ characters),
  email confirmation, password reset by email link (the reset form opens only
  from a real recovery link), optional Google OAuth, optional Turnstile bot
  check. **Two-step verification** with an authenticator app: set up in
  Settings (QR code or key), asked for at every log-in, required for
  coordinators. Sign-out falls back to a local sign-out when offline.
- **Authorisation** — Postgres row-level security on all 14 tables,
  column-level grants for the `authenticated` role, no table access for
  `anon`. Coordinator rights come from `coordinator_memberships`
  (server-provisioned) and need an `aal2` session. Accounts with two-step get
  nothing from a password-only session (restrictive policies).
- **Client routing** — `ProtectedRoute` sends signed-out users to `/login` with a
  same-origin return path; signed-in users are redirected away from Login and
  Register; while a code is required, the code screen replaces every page.

## 8. Security implementation

- RLS everywhere; policies use `(select auth.uid())`; no `using (true)`.
- Two-step enforced in the database: `is_active_coordinator()` and
  `session_meets_mfa()`; the export and delete functions refuse a
  password-only session of a two-step account.
- Column-level grants: browsers can never set `verified`, `is_admin`, points,
  badges, donation counts, review fields, or stage timestamps.
- `SECURITY DEFINER` functions pin `search_path`, check `auth.uid()` and
  revoke execute from `public`/`anon`; trigger functions are not callable.
- Abuse controls: request rate limit and duplicate suppression, advisory-lock
  serialisation, partner-application cap, idempotency keys, optional CAPTCHA.
- Privacy: pseudonymous directory, opt-in by default off, contact releases
  expire, identity-bound email, last-donation date never exposed; data export
  and account deletion for everyone.
- Front end: no `dangerouslySetInnerHTML`, same-origin redirects only, friendly
  errors (no raw database messages), stale-session guards, crash screen.
- Headers (`vercel.json`): Content-Security-Policy (`script-src 'self'
  https://challenges.cloudflare.com`, `frame-src` Turnstile only,
  `connect-src` pinned to the project's Supabase host and Nominatim,
  `frame-ancestors 'none'`), HSTS, `X-Content-Type-Options`,
  `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`,
  `Permissions-Policy`.
- Secrets: only the public anon key is used; `.env` is git-ignored.

## 9. Major features

| Feature | Highlights |
| --- | --- |
| Find blood | Red-cell compatibility, "can help" counts per group, city and partner-reviewed filters, local-first ordering, paging |
| Request blood | Verified partner list, IST deadline with AM/PM, consent, atomic RPC, duplicate and rate-limit protection |
| Request tracking | Dashboard list and per-request timeline, live updates from alerts |
| Coordinator workspace | Partner queue, review/advance with server-enforced rules, match readiness check, two-step required |
| Donor profile | Opt-in listing, location by GPS or list, private notes |
| Notifications | Realtime pop-up, unread badge, mark read / mark all read |
| Two-step verification | QR-code setup, code at log-in, database-enforced, coordinator gate |
| Your data | JSON download of everything held; self-service account deletion with safety checks |
| English / தமிழ் | One-tap switch in the header and Settings, saved on the device, Tamil loaded on demand |
| Help and safety | Blood-compatibility guide, NBTC eligibility, 112/108 |
| Sign-in experience | Card with original pointillist artwork, soft blended background, floating labels, Google button |

## 10. Environment variables and configuration

| Name | Required | Description |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Yes | Public anon/publishable key (RLS-protected) |
| `VITE_TURNSTILE_SITE_KEY` | No | Cloudflare Turnstile site key; turns on the bot check |

Set them in `.env` for local development (copy `.env.example`) and in the
hosting provider for production. **Never** use the service-role key in the
front end. Set the Turnstile site key in Vercel **before** adding its secret
key in Supabase (Authentication → Attack Protection), or every sign-in fails.
Other configuration: Supabase Auth URL configuration, Google provider
(optional), and the CSP host in `vercel.json`.

## 11. Testing procedures and results

| Suite | Command | Result (2026-11-24) |
| --- | --- | --- |
| Lint | `npm run lint` | Clean |
| Translations | `npm run check:i18n` | 415 translated strings, 600 Tamil entries, none missing or unused |
| Unit, component, accessibility | `npm run test:run` | 107 / 107 passing (19 files; axe on 12 screens) |
| Migration structure | `npm run verify:migrations` | 7 / 7 verified |
| Vercel configuration | `npm run verify:vercel` | 24 / 24 checks |
| Database behaviour (migrations) | `npm run test:db` | 103 / 103 checks passing, allowed and denied cases as real users |
| Single-file schema parity | `npm run test:all-in-one` | Identical in 10 catalog areas; re-runnable; 91 / 91 DB checks on it |
| Build | `npm run build` | Passing |
| Browser (end to end) | `npm run test:e2e` | 22 / 22 passing (11 flows × laptop 1280×610 and phone 375×667), fake Supabase |
| Dependency audit | `npm audit` | 0 vulnerabilities |
| Live smoke test | `scripts/live-smoke-test.sql` | 24 / 24 PASS on migrations 1–6 (rolled back); 28 checks once migration 7 is applied |

The browser tests cover: home and emergency numbers, protected-route
redirect, registration validation, forgot password, the Tamil switch (and the
English-only parts), log-in card fit, wrong then right password, the
two-step code, a full blood request through the RPC, no page wider than a
phone in Tamil, and data download plus account deletion.

CI (`.github/workflows/ci.yml`) runs two jobs on every pull request and every
push to `main`: **quality** (lint, translations, tests, migration and Vercel
checks, both DB suites, build) and **e2e** (Playwright with Chromium; the
report is uploaded when a test fails).

## 12. Deployment

1. **Database** — new project: run `supabase/supabase_all_in_one.sql` in the SQL
   Editor; existing project: `supabase link --project-ref <ref>` and
   `supabase db push`. Then run `scripts/live-smoke-test.sql`. Apply
   migration 7 together with the matching front end, after coordinators have
   set up two-step verification.
2. **Auth** — set Site URL and redirect URLs to the production domain; enable
   "Secure password change" and leaked-password protection; optionally add a
   Google OAuth client and Turnstile CAPTCHA.
3. **Front end (Vercel)** — import the repository; `vercel.json` already sets
   the framework (Vite), `npm ci`, `npm run build`, output `dist`, SPA routing
   (missing `/assets/*` return 404), caching and security headers. Add the
   environment variables for Production and Preview. On Vercel the build fails
   with a clear message if the Supabase ones are missing or do not match the
   CSP host. Node 22.x/24.x (`engines`). Full guide: `docs/DEPLOY-VERCEL.md`.
   Note: the GitHub repository is linked to the owner's Vercel project on the
   Hobby plan, which only deploys commits by its own members.
4. **Pilot gate** — provision one verified partner and its coordinators
   server-side before inviting real users (see `docs/OPERATIONS.md`).

## 13. Known limitations and future improvements

Limitations:
- Not deployed yet (Vercel-ready); Auth URLs point to localhost until a domain exists.
- Migration 7 not yet applied live, so data download and account deletion
  return an error on the live project until it is.
- No verified partner provisioned, so the request flow is intentionally inactive.
- Google sign-in disabled until an OAuth client is configured; CAPTCHA off
  until Turnstile keys are added.
- Tamil translations need a native-speaker review; Hindi not started.
- Email-confirmation round trip has not been tested with a real inbox.
- The donor directory is loaded to the browser (paged, up to 10,000 rows) and
  filtered there; fine for the pilot, not for national scale.
- Alerts are in-app only (no SMS, WhatsApp or push yet).
- Supabase Free plan: no point-in-time recovery; projects pause when idle.

Future improvements:
- Admin screen for reviewing partner applications and provisioning coordinators.
- Server-side directory search and counts.
- SMS/WhatsApp/push notifications via Edge Functions; donation-interval reminders.
- Phone OTP sign-in; Hindi translation; installable PWA.
- Error monitoring (e.g. Sentry), uptime checks, privacy-friendly analytics.

Done on 24 Nov 2026 (see `docs/IMPROVEMENT-PLAN.md`): Tamil interface with a
language switch; DPDP Act account deletion and data export; Cloudflare
Turnstile bot check (off until keys are set); authenticator-app two-step
verification enforced by the database; Playwright browser tests in CI; crash
screen (error boundary); `App.jsx` split into hooks; new pointillist sign-in
artwork on a soft blended background; phone layout (compact header,
icon-only bottom bar, tidy footer).
