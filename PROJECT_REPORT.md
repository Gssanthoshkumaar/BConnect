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
   contact details hidden until a match is approved.
4. **Accessibility** — usable by everyone in India: mobile-first, simple
   language, Tamil/English content, screen-reader and keyboard friendly.
5. **Trust** — every privileged rule is enforced in the database, audited, and
   tested.

B Connect is **not an emergency service**; the app points to 112/108 throughout.

## 2. Technology stack

| Layer | Technology | Version |
| --- | --- | --- |
| UI library | React | 19.2 |
| Routing | React Router (lazy routes) | 7.18 |
| Build tool | Vite | 6.4 |
| Styling | Tailwind CSS (custom design tokens) | 3.4 |
| Icons | lucide-react | 1.23 |
| Fonts | Inter Variable, Source Serif 4 Variable (self-hosted, Fontsource) | 5.x |
| Backend-as-a-service | Supabase: Postgres, Auth, PostgREST, Realtime | supabase-js 2.111 |
| Database | PostgreSQL | 17.12 |
| Unit/component tests | Vitest, Testing Library, jsdom | Vitest 4.1 |
| Accessibility tests | axe-core | 4.10 |
| Database tests | PGlite (in-memory Postgres 17) | 0.5.17 |
| Linting | ESLint (react-hooks, react-refresh) | 9.39 |
| Performance audits | Lighthouse (CLI) | 12.6 |
| CI | GitHub Actions | Node 22 |
| Hosting target | Vercel (static SPA + headers) | — |

Runtime: Node.js ≥ 22 for development and CI. The shipped site is static files.

## 3. System architecture

```
Browser (React SPA)
  ├─ AuthContext (App.jsx): session, profile, requests, donors, notifications
  ├─ Pages (lazy) ── PageShell (header, nav, footer, mobile bottom nav)
  ├─ supabase-js ──► Supabase Auth   (email/password, password reset, OAuth)
  │              ──► PostgREST       (tables under RLS, 2 RPCs)
  │              ──► Realtime        (notifications INSERT for the signed-in user)
  └─ fetch ──────► OpenStreetMap Nominatim (reverse geocode city, optional)
Supabase Postgres
  ├─ 14 tables, RLS on all, column-level grants
  ├─ 12 functions (2 RPCs, 10 trigger/helper functions)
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
│  ├─ components/     PageShell, AuthCard, AuthFields, GoogleButton, DawnArt, …
│  ├─ lib/            supabaseClient, pilotApi, utils, validation, locationData, …
│  ├─ data/           partner hospitals list, Tamil/English quotes
│  └─ test/           page, form, registration and accessibility tests
├─ supabase/
│  ├─ migrations/     6 versioned migrations (source of truth)
│  ├─ supabase_all_in_one.sql   the final schema in one re-runnable script
│  └─ legacy-sql/     superseded hand-run helpers (do not run)
├─ scripts/           test-db.mjs, test-all-in-one.mjs, verify-migrations.mjs,
│                     live-smoke-test.sql
├─ public/            optimised logos (WebP/PNG), favicon, robots.txt
├─ brand/             original artwork and intro video (not shipped)
├─ docs/              operations, audits, design notes
├─ config/            deployCheck.mjs (Vercel build guard, shared with checks)
├─ .github/workflows/ci.yml
├─ vercel.json        Vercel build settings, SPA routing, caching, security headers
├─ .vercelignore      files left out of Vercel uploads
└─ CLAUDE.md, AGENT.md, PROJECT_REPORT.md, README.md
```

## 4. Front end

- **App shell** — `App.jsx` restores the Supabase session, loads the profile
  (awaited) and the three lists (background, with `dataStatus` per list),
  subscribes to Realtime notifications, and renders lazy routes inside
  `PageShell`. Loaders ignore results for a user who has signed out.
- **Navigation** — header (logo, city, Request blood, alerts bell, account
  menu), grey nav row (Home, Find blood, Request blood, Dashboard), emergency
  strip (112/108), compact footer, and a bottom tab bar on phones. Every page
  sets its own tab title.
- **Pages** — Home (blood-group search, Tamil/English quotes), Find blood
  (compatibility counts, city and partner-reviewed filters, pages of 60),
  Request blood (IST deadline, verified partner, consent), Dashboard (requests
  and timeline), Notifications, Profile (directory opt-in, location),
  Settings (alerts, location, help & safety), Coordinator workspace, Partner
  application, Legal pages (Privacy, Terms, Safety with blood-compatibility
  guide), Login/Register/Forgot/Reset (shared card design with pointillist
  "Dawn" artwork), 404.
- **Design system** — Tailwind tokens: brand red (`#DF1827`), neutral greys,
  paper/field colours for the sign-in card, Inter and Source Serif 4,
  `short`/`tiny` screens for short laptop and phone windows.
- **Performance** — route-level code splitting, vendor chunks, self-hosted
  fonts, WebP logos, canvas artwork painted in 8 ms slices. Production build
  is about 1 MB in total; Lighthouse mobile 92–96, desktop 100.

## 5. Back end and database (Supabase)

### Tables

| Table | Purpose | Browser access |
| --- | --- | --- |
| `profiles` | Each user's private profile (name, phone, blood group, DOB, city, availability) | Own row only; insert/update of safe columns |
| `donor_directory` | Pseudonymous projection of opted-in donors (no contact data) | Available donors + own entry; 8 safe columns |
| `blood_requests` | Emergency requests with status workflow | Requester + partner coordinators read; coordinators update workflow columns |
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

### Functions and triggers

| Function | Kind | Role |
| --- | --- | --- |
| `create_pilot_request(...)` | RPC (authenticated) | Validates every field, 5/hour limit, 10-minute duplicate check, idempotency key, writes consent + request atomically |
| `coordinator_match_ready(uuid)` | RPC (authenticated) | Tells a coordinator whether protected approvals exist |
| `is_valid_blood_group(text)` | Helper | The eight ABO/Rh groups |
| `sync_donor_directory_from_profile` | Trigger | Keeps the pseudonymous directory in sync |
| `bind_profile_email_to_identity` | Trigger | Profile email always comes from `auth.users` |
| `reset_verification_on_identity_change` | Trigger | Self-edited blood group/DOB loses partner verification |
| `enforce_blood_request_transition` | Trigger | Status workflow; MATCHED needs eligibility + approval |
| `enforce_request_rate_limit` | Trigger | Rate limit re-checked under an advisory lock |
| `stamp_blood_request_times` | Trigger | Stage timestamps from the database clock |
| `audit_blood_request_change` | Trigger | Writes `request_audit_log` |
| `limit_pending_organization_applications` | Trigger | Max 3 pending applications, race-safe |
| `handle_new_user` | Optional hook | Not attached; never invents a blood group |

Request status workflow: `DRAFT → REVIEWED → MATCHED → CONFIRMED → FULFILLED`,
with `CANCELLED` possible from any non-final state (legacy `OPEN` → `REVIEWED`).

### Configuration

- Schema source: `supabase/migrations/` (6 files, all applied live and recorded
  in `supabase_migrations.schema_migrations`); single-file equivalent:
  `supabase/supabase_all_in_one.sql`.
- Realtime publication `supabase_realtime` includes `public.notifications`.
- Auth: email/password enabled; Google provider currently disabled; Site URL
  and redirects set to local development (`localhost:5173`, `:4173`) until a
  production domain exists.

## 6. API endpoints and integrations

| Integration | Endpoint / object | Used by |
| --- | --- | --- |
| Supabase Auth | `signUp`, `signInWithPassword`, `signInWithOAuth('google')`, `resetPasswordForEmail`, `updateUser`, `signOut` | Register, Login, Forgot/Reset, account menu |
| Supabase Auth settings | `GET /auth/v1/settings` (anon key) | Google button: is the provider on? |
| PostgREST tables | `profiles`, `donor_directory`, `blood_requests`, `notifications`, `pilot_organizations`, `organization_applications`, `coordinator_memberships` | Pages via supabase-js |
| PostgREST RPC | `create_pilot_request`, `coordinator_match_ready` | Request form, coordinator workspace |
| Supabase Realtime | channel `user-notifications-<uid>`, `INSERT` on `notifications` filtered by `user_id` | Live alerts and badge |
| OpenStreetMap Nominatim | `GET /reverse?format=json&lat&lon&zoom=12` | Optional "use my city" (only the city name is kept, on the device) |

There is no custom backend server; privileged operations run server-side with
the service role (operator tooling, not part of this repository).

## 7. Authentication and authorisation

- **Authentication** — Supabase Auth with email + password (8+ characters),
  email confirmation, password reset by email link (the reset form opens only
  from a real recovery link), optional Google OAuth. Sign-out falls back to a
  local sign-out when offline.
- **Authorisation** — Postgres row-level security on all 14 tables, column-level
  grants for the `authenticated` role, no table access for `anon`. Coordinator
  rights come from `coordinator_memberships` (server-provisioned).
- **Client routing** — `ProtectedRoute` sends signed-out users to `/login` with a
  same-origin return path; signed-in users are redirected away from Login and
  Register.

## 8. Security implementation

- RLS everywhere; policies use `(select auth.uid())`; no `using (true)`.
- Column-level grants: browsers can never set `verified`, `is_admin`, points,
  badges, donation counts, review fields, or stage timestamps.
- `SECURITY DEFINER` functions pin `search_path` and revoke execute from
  `public`/`anon`; trigger functions are not callable.
- Abuse controls: request rate limit and duplicate suppression, advisory-lock
  serialisation, partner-application cap, idempotency keys.
- Privacy: pseudonymous directory, opt-in by default off, contact releases
  expire, identity-bound email, last-donation date never exposed.
- Front end: no `dangerouslySetInnerHTML`, same-origin redirects only, friendly
  errors (no raw database messages), stale-session guards.
- Headers (`vercel.json`): Content-Security-Policy (`script-src 'self'`,
  `connect-src` pinned to the project's Supabase host and Nominatim,
  `frame-ancestors 'none'`), HSTS, `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Cross-Origin-Opener-Policy`, `Permissions-Policy`.
- Supabase Security Advisor: 0 errors; 2 intended warnings (the two RPCs are
  callable by signed-in users by design); 1 Auth setting to enable (leaked
  password protection).
- Secrets: only the public anon key is used; `.env` is git-ignored.

## 9. Major features

| Feature | Highlights |
| --- | --- |
| Find blood | Red-cell compatibility, "can help" counts per group, city and partner-reviewed filters, local-first ordering, paging |
| Request blood | Verified partner list, IST deadline with AM/PM, consent, atomic RPC, duplicate and rate-limit protection |
| Request tracking | Dashboard list and per-request timeline, live updates from alerts |
| Coordinator workspace | Partner queue, review/advance with server-enforced rules, match readiness check |
| Donor profile | Opt-in listing, location by GPS or list, private notes |
| Notifications | Realtime pop-up, unread badge, mark read / mark all read |
| Help and safety | Blood-compatibility guide, NBTC eligibility, 112/108, Tamil/English |
| Sign-in experience | Card design with original pointillist artwork, floating labels, Google button, fits 360×640 to 1920×1080 |

## 10. Environment variables and configuration

| Name | Required | Description |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Yes | Public anon/publishable key (RLS-protected) |

Set them in `.env` for local development (copy `.env.example`) and in the
hosting provider for production. **Never** use the service-role key in the
front end. Other configuration: Supabase Auth URL configuration, Google
provider (optional), and the CSP host in `vercel.json`.

## 11. Testing procedures and results

| Suite | Command | Result (2026-11-24) |
| --- | --- | --- |
| Lint | `npm run lint` | Clean |
| Unit, component, accessibility | `npm run test:run` | 88 / 88 passing (14 files, axe on 11 pages) |
| Migration structure | `npm run verify:migrations` | 6 / 6 verified |
| Vercel configuration | `npm run verify:vercel` | 22 / 22 checks; `vercel.json` valid against Vercel's schema |
| Database behaviour (migrations) | `npm run test:db` | 74 / 74 checks passing |
| Single-file schema parity | `npm run test:all-in-one` | Identical in 10 catalog areas; re-runnable; 64 / 64 DB checks on it |
| Build | `npm run build` | Passing |
| Dependency audit | `npm audit` | 0 vulnerabilities |
| Live smoke test | `scripts/live-smoke-test.sql` | 24 / 24 PASS, rolled back, 0 rows left |
| Lighthouse (production build) | CLI 12.6 | Home/Login mobile 92–96 performance, 100 accessibility, best practices and SEO; desktop 100 |
| Viewport fit | Browser | Login and all Register steps fit 360×640 → 1920×1080 without scrolling |

CI (`.github/workflows/ci.yml`) runs lint, tests, migration checks, both DB
suites and the build on every pull request and every push to `main`.

## 12. Deployment

1. **Database** — new project: run `supabase/supabase_all_in_one.sql` in the SQL
   Editor; existing project: `supabase link --project-ref <ref>` and
   `supabase db push`. Then run `scripts/live-smoke-test.sql`.
2. **Auth** — set Site URL and redirect URLs to the production domain; enable
   "Secure password change" and leaked-password protection; optionally add a
   Google OAuth client.
3. **Front end (Vercel)** — import the repository; `vercel.json` already sets
   the framework (Vite), `npm ci`, `npm run build`, output `dist`, SPA routing
   (missing `/assets/*` return 404), caching and security headers. Add the two
   environment variables for Production and Preview. On Vercel the build fails
   with a clear message if they are missing or do not match the CSP host, and
   `index.html` gets a `preconnect` to Supabase. Node 22.x/24.x
   (`engines`). Full guide: `docs/DEPLOY-VERCEL.md`.
4. **Pilot gate** — provision one verified partner and its coordinators
   server-side before inviting real users (see `docs/OPERATIONS.md`).

## 13. Known limitations and future improvements

Limitations:
- Not deployed yet (Vercel-ready); Auth URLs point to localhost until a domain exists.
- No verified partner provisioned, so the request flow is intentionally inactive.
- Google sign-in disabled until an OAuth client is configured.
- Email-confirmation round trip has not been tested with a real inbox.
- The donor directory is loaded to the browser (paged, up to 10,000 rows) and
  filtered there; fine for the pilot, not for national scale.
- Alerts are in-app only (no SMS, WhatsApp or push yet).
- Supabase Free plan: no point-in-time recovery; projects pause when idle.

Future improvements:
- Server-side directory search and counts; context split for fewer re-renders.
- SMS/WhatsApp/push notifications via Edge Functions; donation-interval reminders.
- Phone OTP sign-in; full Tamil and Hindi translations; installable PWA.
- DPDP Act 2023 review: consent records, account deletion and data export.
- Error monitoring (e.g. Sentry), uptime checks, privacy-friendly analytics,
  and end-to-end tests (Playwright) in CI.
