# B Connect Pilot Rollout Implementation Plan

> **Historical plan (August 2026)**, kept for the record. The hospital-partner model it describes was replaced by person-to-person requests on 25 Nov 2026.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver and verify the code-controlled portions of a secure one-partner B Connect pilot, while preserving owner-controlled database and clinical-operation gates.

**Architecture:** The React client is a minimal participant/coordinator interface backed by strict Supabase RLS and versioned migrations. Privileged organization, eligibility, match, contact-release, and messaging operations remain server-side and are explicitly excluded from the browser.

**Tech Stack:** React 19, Vite 6, Supabase JS/PostgreSQL RLS, Vitest, ESLint, GitHub Actions.

**Spec:** `docs/PRODUCT_ROADMAP_CHECKLIST.md`, `docs/PILOT_COORDINATION_DESIGN.md`, and `docs/OPERATIONS.md`.

## Global Constraints

- Never expose a service-role key, Twilio credential, phone number, address, clinical note, or exact location to the public browser flow.
- Never apply migrations, create coordinator memberships, or approve a match with the browser anon key.
- Preserve the legacy `main` checkout; work only on `codex/bconnect-production-foundation` until reviewed.
- Mark a checklist item complete only after its stated verification succeeds.

---

### Task 1: Establish the roadmap and release boundary

**Files:**
- Create: `docs/PRODUCT_ROADMAP_CHECKLIST.md`
- Create: `docs/superpowers/plans/2026-08-19-bconnect-pilot-rollout.md`

**Interfaces:**
- Consumes: existing migration, pilot design, and operations documents.
- Produces: the authoritative release checklist used by all later tasks.

- [x] **Step 1: Record every code-controlled and owner-controlled launch gate.**

- [x] **Step 2: Verify documentation formatting and source references.**

Run: `git diff --check`

Expected: no whitespace errors.

### Task 2: Verify the local secure-pilot implementation

**Files:**
- Modify: `docs/PRODUCT_ROADMAP_CHECKLIST.md`
- Inspect: `src/App.jsx`, `src/pages/RequestBloodPage.jsx`, `src/pages/CoordinatorPage.jsx`, `src/lib/pilotWorkflow.js`, `supabase/migrations/*.sql`

**Interfaces:**
- Consumes: the pilot migration and React routes.
- Produces: verified local code checks and accurate checklist status.

- [x] **Step 1: Run lint, unit tests, and production build.**

Run: `npm run check`

Expected: lint, Vitest, and Vite build pass.

- [x] **Step 2: Run a local HTTP smoke check against the hardened dev server.**

Run: `Invoke-WebRequest http://127.0.0.1:5174/ -UseBasicParsing`

Expected: HTTP 200.

- [x] **Step 3: Update only the verified local-checklist rows.**

### Task 3: Verify the hosted schema before pilot activation

**Files:**
- Modify: `docs/OPERATIONS.md`
- Inspect: `supabase/migrations/20260814163946_bconnect_security_baseline.sql`, `supabase/migrations/20260814172516_pilot_coordination.sql`

**Interfaces:**
- Consumes: the Supabase project owner’s SQL Editor output.
- Produces: verified table/policy evidence or a precise deployment blocker.

- [ ] **Step 1: Run the five-table `to_regclass` query in the SQL Editor.**

```sql
select
  to_regclass('public.pilot_organizations') as pilot_organizations,
  to_regclass('public.coordinator_memberships') as coordinator_memberships,
  to_regclass('public.request_consents') as request_consents,
  to_regclass('public.match_approvals') as match_approvals,
  to_regclass('public.request_audit_log') as request_audit_log;
```

Expected: each value is a table name, not `NULL`.

- [ ] **Step 2: Provision one verified partner and named coordinator through a server-side owner workflow.**

Expected: the browser coordinator page can read only its own active membership.

### Task 4: Pilot acceptance and release handoff

**Files:**
- Modify: `docs/OPERATIONS.md`
- Modify: `docs/PRODUCT_ROADMAP_CHECKLIST.md`

**Interfaces:**
- Consumes: passing local checks and owner-supplied hosted verification.
- Produces: an explicit pilot go/no-go decision.

- [ ] **Step 1: Test requester, donor, coordinator, and unauthorized accounts against the documented RLS matrix.**

- [ ] **Step 2: Record the one-partner operational owner, escalation route, retention policy, and incident contact.**

- [ ] **Step 3: Mark only demonstrated pilot gates complete and retain all incomplete gates as public-launch blockers.**
