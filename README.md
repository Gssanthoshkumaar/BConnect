# B Connect

**Connect. Donate. Save Lives.** B Connect is a blood-donation web app for India. A patient's family finds compatible donors and **asks a donor directly**. The donor accepts or declines; once a donor accepts, both people see each other's name, phone and email (and address only if that person allows it) and can chat to arrange the donation at a licensed blood bank or hospital. Contact details never appear in any list.

> **Status: pilot, live at [b-connects.vercel.app](https://b-connects.vercel.app).** The test data was cleared on 26 Nov 2026, so the live site starts empty. B Connect is **not an emergency service** — in an emergency call **112** (or **108** for an ambulance). Blood must be donated at a licensed blood bank or hospital, which checks eligibility; buying or selling blood is illegal in India.

## Features

- **Find blood** — choose the patient's blood group and see every compatible donor (red-cell compatibility, exact group first, your city first); filter by city or partner-reviewed donors. Donors appear only if they opted in, by name, blood group and city; your own entry is not shown to you.
- **Ask donors directly** — a **Request** button on every donor card, or the Request blood page (pick up to 3 compatible donors). A short form: blood group, units, hospital or blood bank, IST deadline, message.
- **Accept or decline** — the donor gets an alert and answers with one tap; a declined requester is told to try another donor.
- **Contacts and chat** — after acceptance: tap-to-call phone, email, address (only if shared), and a live chat between the two people. Block and report are one tap away.
- **Chat-style notifications** — one row per person (avatar, last alert, unread count) with filter chips: All · Requests · Accepted · Declined · Messages · General.
- **Dashboard** — "Requests I sent" and "Requests for me" with status and a link to each conversation.
- **Accounts** — email sign-up in 4 steps, log in, password reset, and **Continue with Google**. A Google account fills in a one-time **Complete your profile** form (phone, date of birth 18+, blood group, country/state/city, terms) before it can open any other signed-in page; the database also refuses the donor list and requests until then. A failed Google sign-in or an expired email link lands on the login page with a clear message. Optional Cloudflare Turnstile bot check.
- **Two-step verification** — authenticator-app codes at log-in, set up in Settings. Enforced by the database: an account with two-step turned on gets nothing from its password alone.
- **English and தமிழ்** — the interface switches to Tamil from the header or Settings and remembers the choice on the device. Sign-in pages, the header city picker and the footer stay in English by design.
- **Your data (DPDP Act 2023)** — download everything held about you as JSON, or permanently delete your account, from Settings → Your data.
- **Profile and settings** — directory opt-in (hiding yourself asks for confirmation first), city, browser alerts, language, contact sharing (address on/off), blocked people, two-step verification, your data, help and safety.
- **Safety limits** — at most 3 requests waiting and 5 a day per person, no duplicate requests to the same donor, 20 messages a minute, all enforced by the database.
- **Mobile-first** — compact header, icon-only bottom bar, one-line emergency strip; laptops get the full header and navigation.
- **Accessible and fast** — axe-tested, keyboard and screen-reader friendly, crash screen instead of a blank page, lazy-loaded pages; Tamil is downloaded only when chosen.

## Technology

| Area | Stack |
| --- | --- |
| Front end | React 19, React Router 7 (lazy routes), Vite 6, Tailwind CSS 3, lucide-react icons |
| Fonts | Self-hosted Inter (UI) and Source Serif 4 (sign-in headlines); system Tamil fonts |
| Languages | Built-in translation layer (no dependency): English keys, Tamil dictionary in `src/data/i18n/ta/` |
| Back end | Supabase: Postgres 17 with row-level security, Auth (password, TOTP two-step, optional CAPTCHA), PostgREST, Realtime |
| Tests | Vitest + Testing Library + jsdom, axe-core, PGlite (in-memory Postgres), Playwright (browser) |
| Hosting | Vercel (`vercel.json`: build settings, SPA routing, caching, CSP and security headers) |
| CI | GitHub Actions (`.github/workflows/ci.yml`): quality job and browser-test job |

## Getting started

Requires **Node.js 22 or later**.

```bash
npm install
cp .env.example .env      # then fill in the values below
npm run dev               # http://localhost:5173
```

### Environment variables

| Variable | Where to find it | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API | e.g. `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Supabase → Project Settings → API (anon / publishable key) | Public by design; protected by RLS |
| `VITE_TURNSTILE_SITE_KEY` | Cloudflare → Turnstile (optional) | Turns on the bot check; set it **before** enabling CAPTCHA in Supabase (see docs/DEPLOY-VERCEL.md) |

Never put a **service-role** key in the front end or in `.env` files that ship to the browser. `.env` is git-ignored; only `.env.example` (placeholders) is committed. Without the Supabase variables the app runs in a local **preview mode** that saves nothing.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with hot reload |
| `npm run build` / `npm run preview` | Production build to `dist/` / serve it on port 4173 |
| `npm run lint` | ESLint (React hooks and refresh rules) |
| `npm run check:i18n` | Every translated string has Tamil, and no Tamil entry is unused |
| `npm run test:run` | Vitest unit, component and axe accessibility tests (144 in 24 files) |
| `npm run verify:migrations` | Structural safety checks on every migration |
| `npm run verify:vercel` | Checks `vercel.json` (build, routing, caching, security headers, CSP ↔ Supabase URL) |
| `npm run test:db` | Applies all migrations to an in-memory Postgres and tests RLS, grants, triggers and RPCs as real users (180 checks) |
| `npm run test:all-in-one` | Proves `supabase/supabase_all_in_one.sql` builds the same database, then runs the DB tests against it |
| `npm run check` | All of the above plus the build — the pre-merge quality gate (also run by CI) |
| `npm run test:e2e` | Playwright browser tests on the production build at 1280×610 and 375×667, against a fake Supabase (28) |

## Database

The schema is versioned in `supabase/migrations/` and applied in order with `supabase db push`:

1. `20260814163946_bconnect_security_baseline.sql` — profiles, requests, notifications, donor directory, RLS.
2. `20260814172516_pilot_coordination.sql` — partners, coordinators, consents, eligibility, matches, audit log.
3. `20261123120000_audit_remediation.sql` — typed deadline, the `create_pilot_request` RPC, blood-group validation, identity-bound email, notification read state and Realtime.
4. `20261123130000_foreign_key_indexes.sql` — an index for every foreign key.
5. `20261123140000_directory_opt_in.sql` — members see only donors who chose to be listed.
6. `20261124100000_second_pass_hardening.sql` — verification reset on self-edits, opt-in default, expiring contact releases, race-safe rate limits, database-clock timestamps.
7. `20261124150000_privacy_rights_and_mfa.sql` — `export_my_data()` and `delete_my_account()` (DPDP Act), coordinators need a two-step session, and accounts with two-step get nothing from a password-only session.
8. `20261125100000_person_to_person_requests.sql` — direct requests (`send_donation_request`, `respond_to_donation_request`, `cancel_donation_request`), contact sharing after acceptance (`get_donation_contacts`), chat (`donation_messages`, `send_donation_message`), blocks and reports, typed alerts.
9. `20261125120000_p2p_review_fixes.sql` — security-review fixes: blocks cannot be detected, reports may name only your own requests, contacts and chat close 7 days after the need.
10. `20261125140000_directory_real_names.sql` — the donor list shows people's names instead of "Donor 1a2b3c4d" and refreshes when a name changes.
11. `20261125160000_directory_name_whitespace.sql` — tabs and Unicode spaces in a name are treated as spaces (security-review fix).
12. `20261126100000_directory_full_names.sql` — the full name as typed (owner's choice), cut at 60 characters.
13. `20261126120000_require_complete_profile.sql` — `profile_is_complete()`: the donor list and every request/chat function stay closed until a profile has blood group, phone, date of birth and city.

All thirteen migrations are applied to the live project (7–13 on 25–26 Nov 2026; the live smoke test passes 34 / 34). The old hospital tables stay in the database, unused by the app. All test accounts and their data were deleted from the live project on 26 Nov 2026 (schema, policies and settings kept). **One-file alternative:** [`supabase/supabase_all_in_one.sql`](supabase/supabase_all_in_one.sql) contains the whole final schema (17 tables, 28 functions, 8 triggers, 39 RLS policies, grants, Realtime). It is re-runnable, drops nothing and runs in one transaction. `scripts/live-smoke-test.sql` checks the signed-in journeys on a live project (34 checks) and rolls everything back.

Do not run the old helpers in `supabase/legacy-sql/`.

## Deployment (Vercel)

The repository is ready for Vercel: `vercel.json` sets the framework, build, output, SPA routing, caching and security headers, so importing it needs no manual settings. Full guide: **[docs/DEPLOY-VERCEL.md](docs/DEPLOY-VERCEL.md)**.

1. Vercel → **Add New → Project → Import** this repository (settings are read from `vercel.json`).
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (and optionally `VITE_TURNSTILE_SITE_KEY`) for **Production and Preview**, then deploy.
3. In Supabase → Authentication → URL Configuration, set the Site URL to the Vercel/custom domain and add `https://<domain>/**` (plus preview URLs) to the redirect list.
4. For Google sign-in: create a **Web application** OAuth client in Google Cloud with the origin `https://<domain>` and the redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`, then paste its Client ID and Client Secret into Supabase → Authentication → Providers → Google. If Google sign-in returns to the login page, check Supabase's auth log: `invalid_client` means the secret does not match the client.

The Vercel build stops with a clear message if the variables are missing or point to a Supabase project the Content-Security-Policy does not allow (`npm run verify:vercel` runs the same check locally).

## Project layout

```
src/
  App.jsx              providers, error boundary, two-step gate, routes
  pages/               one lazy-loaded component per route (16)
  components/          PageShell, AuthCard, settings sections, language switch, …
  lib/                 Supabase client, data hooks, validation, i18n, MFA, CAPTCHA, account API, profile completion
  data/i18n/ta/        Tamil dictionary (English text is the key)
  assets/auth/         sign-in artwork (AVIF/WebP, 1x/2x)
  test/                component, accessibility and Tamil tests
e2e/                   Playwright browser tests + fake Supabase
supabase/              migrations, single-file schema, legacy (do not run)
scripts/               DB tests, migration and Vercel verifiers, translation checker, smoke test, art generator
docs/                  deployment, operations, audits, plans
```

## Project documentation

| Document | Contents |
| --- | --- |
| [PROJECT_REPORT.md](PROJECT_REPORT.md) | Full technical report: architecture, schema, security, testing, deployment, limitations |
| [CLAUDE.md](CLAUDE.md) / [AGENT.md](AGENT.md) | Guidelines for AI coding assistants and contributors |
| [docs/DEPLOY-VERCEL.md](docs/DEPLOY-VERCEL.md) | Step-by-step Vercel deployment, Turnstile setup, post-deploy checks |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | Database deployment, migrations, privacy requests, two-step resets, incident handling |
| [docs/IMPROVEMENT-PLAN.md](docs/IMPROVEMENT-PLAN.md) | The 24 Nov 2026 plan: Tamil, DPDP rights, CAPTCHA and two-step, browser tests, housekeeping |
| [docs/AUDIT-SECOND-PASS-REPORT.md](docs/AUDIT-SECOND-PASS-REPORT.md) | Security, quality and performance audit |

## Safety commitments

- No public donor phone numbers, emails, addresses, dates of birth, donation dates or medical notes.
- Donors opt in to the directory (name, blood group and city only) and can hide themselves at any time.
- Contact details are shared only between the two people of an accepted request; the address only if its owner allows it.
- Requests, answers and messages go through database functions with limits; people can block and report.
- No browser-controlled admin, verification, reward or history permissions.
- People can download or erase their data themselves; erasure waits only while live patient care depends on it.
- No client-side SMS endpoint; all privileged work is server-side.
