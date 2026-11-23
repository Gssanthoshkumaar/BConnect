# B Connect

**Connect. Donate. Save Lives.** B Connect is a blood-donation coordination web app for India. A patient's family can find compatible donors and send a request to a verified partner hospital or blood bank; a partner coordinator reviews it and arranges a safe match. Donor contact details stay private until a match is approved.

> **Status: pilot.** The app is not approved for public launch. Real-world matching starts only after one verified partner and its coordinators are onboarded (see [docs/OPERATIONS.md](docs/OPERATIONS.md)). B Connect is **not an emergency service** — in an emergency call **112** (or **108** for an ambulance).

## Features

- **Find blood** — choose the patient's blood group and see every compatible donor (red-cell compatibility, exact group first, your city first), filter by city or partner-reviewed donors. Donors appear only if they opted in, under a pseudonym.
- **Request blood** — a 4-section form with an India-time (IST) deadline picker; requests go to a verified partner through one atomic, rate-limited database function.
- **Dashboard** — your requests with a live status timeline, quick actions, and donor availability.
- **Real-time alerts** — in-app notifications (Supabase Realtime) with an unread badge.
- **Coordinator workspace** — partner coordinators review and advance requests; matching needs a recorded eligibility review and approved match.
- **Accounts** — email sign-up in 4 steps, log in, password reset; Google sign-in appears automatically once it is enabled in Supabase.
- **Profile and settings** — opt in/out of the donor directory, location, alerts, help and safety (English / தமிழ்).
- **Accessible and fast** — WCAG-minded (axe-tested, keyboard and screen-reader friendly), mobile-first, Lighthouse 96–100.

## Technology

| Area | Stack |
| --- | --- |
| Front end | React 19, React Router 7 (lazy routes), Vite 6, Tailwind CSS 3, lucide-react icons |
| Fonts | Self-hosted Inter (UI) and Source Serif 4 (sign-in headlines) via Fontsource |
| Back end | Supabase: Postgres 17 with row-level security, Auth, PostgREST, Realtime |
| Tests | Vitest + Testing Library + jsdom, axe-core, PGlite (in-memory Postgres) |
| Hosting | Vercel (`vercel.json`: build settings, SPA routing, caching, CSP and security headers) |
| CI | GitHub Actions (`.github/workflows/ci.yml`) |

## Getting started

Requires **Node.js 22 or later**.

```bash
npm install
cp .env.example .env      # then fill in the two values below
npm run dev               # http://localhost:5173
```

### Environment variables

| Variable | Where to find it | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API | e.g. `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Supabase → Project Settings → API (anon / publishable key) | Public by design; protected by RLS |

Never put a **service-role** key in the front end or in `.env` files that ship to the browser. `.env` is git-ignored; only `.env.example` (placeholders) is committed. Without these variables the app runs in a local **preview mode** that saves nothing.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with hot reload |
| `npm run build` / `npm run preview` | Production build to `dist/` / serve it on port 4173 |
| `npm run lint` | ESLint (React hooks and refresh rules) |
| `npm run test:run` | Vitest unit, component and axe accessibility tests |
| `npm run verify:migrations` | Structural safety checks on every migration |
| `npm run verify:vercel` | Checks `vercel.json` (build, routing, caching, security headers, CSP ↔ Supabase URL) |
| `npm run test:db` | Applies all migrations to an in-memory Postgres and tests RLS, grants, triggers and RPCs as real users |
| `npm run test:all-in-one` | Proves `supabase/supabase_all_in_one.sql` builds the same database, then runs the DB tests against it |
| `npm run check` | All of the above plus the build — the pre-merge quality gate (also run by CI) |

## Database

The schema is versioned in `supabase/migrations/` and applied in order with `supabase db push`:

1. `20260814163946_bconnect_security_baseline.sql` — profiles, requests, notifications, donor directory, RLS.
2. `20260814172516_pilot_coordination.sql` — partners, coordinators, consents, eligibility, matches, audit log.
3. `20261123120000_audit_remediation.sql` — typed deadline, the `create_pilot_request` RPC, blood-group validation, identity-bound email, notification read state and Realtime.
4. `20261123130000_foreign_key_indexes.sql` — an index for every foreign key.
5. `20261123140000_directory_opt_in.sql` — members see only donors who chose to be listed.
6. `20261124100000_second_pass_hardening.sql` — verification reset on self-edits, opt-in default, expiring contact releases, race-safe rate limits, database-clock timestamps.

All six are applied to the live project. **One-file alternative:** [`supabase/supabase_all_in_one.sql`](supabase/supabase_all_in_one.sql) contains the whole schema (14 tables, 12 functions, 8 triggers, 21 RLS policies, grants, Realtime). Paste it into the Supabase SQL Editor to set up a new project; it is re-runnable, drops nothing and runs in one transaction. `scripts/live-smoke-test.sql` checks the signed-in journeys on a live project and rolls everything back.

Do not run the old helpers in `supabase/legacy-sql/`.

## Deployment (Vercel)

The repository is ready for Vercel: `vercel.json` sets the framework, build, output, SPA routing, caching and security headers, so importing it needs no manual settings. Full guide: **[docs/DEPLOY-VERCEL.md](docs/DEPLOY-VERCEL.md)**.

1. Vercel → **Add New → Project → Import** this repository (settings are read from `vercel.json`).
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for **Production and Preview**, then deploy.
3. In Supabase → Authentication → URL Configuration, set the Site URL to the Vercel/custom domain and add `https://<domain>/**` (plus your preview URLs) to the redirect list.

The Vercel build stops with a clear message if the variables are missing or point to a Supabase project the Content-Security-Policy does not allow (`npm run verify:vercel` runs the same check locally).

## Project documentation

| Document | Contents |
| --- | --- |
| [PROJECT_REPORT.md](PROJECT_REPORT.md) | Full technical report: architecture, schema, security, testing, deployment, limitations |
| [CLAUDE.md](CLAUDE.md) / [AGENT.md](AGENT.md) | Guidelines for AI coding assistants and contributors |
| [docs/DEPLOY-VERCEL.md](docs/DEPLOY-VERCEL.md) | Step-by-step Vercel deployment and post-deploy checks |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | Database deployment, Auth settings, pilot gate, incident handling |
| [docs/AUDIT-SECOND-PASS-REPORT.md](docs/AUDIT-SECOND-PASS-REPORT.md) | Latest security, quality and performance audit |

## Safety commitments

- No public donor phone numbers, emails, addresses, dates of birth, donation dates or medical notes.
- Donors opt in to the pseudonymous directory and can hide themselves at any time.
- No browser-controlled admin, verification, reward, history or coordinator permissions.
- No client-side SMS endpoint; all privileged work is server-side.
