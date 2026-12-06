# Pilot Coordination Implementation Plan

> **Historical plan (August 2026)**, kept for the record. The hospital-partner model it describes was replaced by person-to-person requests on 25 Nov 2026.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a single-partner coordinator pilot flow with secure lifecycle controls, consent, operational visibility, and accessible user guidance.

**Architecture:** Add an additive Supabase migration for partner/coordinator entities and request lifecycle enforcement. The React client renders participant and coordinator workspaces from RLS-protected rows and hides incomplete public reward/admin features.

**Tech Stack:** React 19, Vite, Supabase JS/PostgreSQL RLS, Vitest, GitHub Actions.

**Spec:** `docs/PILOT_COORDINATION_DESIGN.md`

## Global Constraints

- Do not apply migrations or provision a coordinator with the browser anon key.
- Never expose direct contact details before a coordinator-approved release.
- No browser writes to verification, audit, donation-history, reward, or role records.
- Keep a verified hospital/blood-bank partner in the review loop before any public launch.

---

### Task 1: Add pilot data model and lifecycle enforcement

**Files:** `supabase/migrations/<generated>_pilot_coordination.sql`

- [x] Generate the migration with `supabase migration new pilot_coordination`.
- [x] Create organizations, applications, memberships, consents, contact releases, and immutable audit-log tables with explicit grants and RLS.
- [x] Add request lifecycle/assignment columns, a coordinator-membership predicate, and an audit trigger.

### Task 2: Add pure lifecycle tests and client API

**Files:** `src/lib/pilotWorkflow.js`, `src/lib/pilotWorkflow.test.js`, `src/lib/pilotApi.js`

- [x] Write failing status-transition and consent tests.
- [x] Implement pure lifecycle guards and a narrow Supabase client adapter.
- [x] Run focused Vitest tests.

### Task 3: Build participant safety flow

**Files:** `src/pages/RequestBloodPage.jsx`, `src/pages/PilotSafetyPage.jsx`, `src/pages/LegalPage.jsx`, `src/App.jsx`

- [x] Require consent before request submission and submit a draft for review.
- [x] Add clear dispatch/hospital escalation guidance, consent, privacy, and terms pages.
- [x] Add offline/low-data states and an accessible language selector.

### Task 4: Build the coordinator workspace

**Files:** `src/pages/CoordinatorPage.jsx`, `src/components/CoordinatorQueue.jsx`, `src/components/RequestTimeline.jsx`, `src/App.jsx`, `src/components/PageShell.jsx`

- [ ] Render the signed-in coordinator’s queue, lifecycle controls, and redacted audit timeline.
- [ ] Gate visual access on membership while relying on RLS for actual authorization.
- [ ] Hide unfinished admin, leaderboard, reward, and browser donation-history routes.

### Task 5: Add operational documentation and verification

**Files:** `docs/OPERATIONS.md`, `README.md`, `.github/workflows/ci.yml`

- [x] Document partner provisioning, document review, contact-release, incident escalation, and accessibility checks.
- [x] Run `npm run check`, `npm audit`, migration lint if a local database is available, and a local HTTP smoke check (the local database was not available, so migration lint remains a deployment prerequisite).
