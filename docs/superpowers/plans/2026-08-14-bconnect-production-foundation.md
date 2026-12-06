# B Connect Production Foundation Implementation Plan

> **Historical plan (August 2026)**, kept for the record. The hospital-partner model it describes was replaced by person-to-person requests on 25 Nov 2026.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the prototype into a safer, testable foundation for a verified coordination pilot.

**Architecture:** The browser keeps only public directory data and authenticated user state. A versioned SQL migration is the database source of truth; paid delivery, clinical verification, and role elevation stay out of browser authority.

**Tech Stack:** React 19, Vite 6, Supabase JS, PostgreSQL RLS, Vitest, GitHub Actions, Vercel.

**Spec:** `docs/PRODUCTION_FOUNDATION_SPEC.md`

## Global Constraints

- Never expose service-role or Twilio credentials to the browser.
- Do not apply hosted database changes with the anon key.
- Keep exact GPS coordinates out of persisted browser state.
- Treat hospital verification and pilot onboarding as owner-controlled operations.

---

### Task 1: Quality and test foundation

**Files:** `package.json`, `eslint.config.js`, `src/lib/validation.js`, `src/lib/validation.test.js`, `.github/workflows/ci.yml`.

- [ ] Write failing tests for emergency-request validation.
- [ ] Add Vitest and implement the smallest validation module.
- [ ] Repair lint and add test/CI scripts.

### Task 2: Remove untrusted SMS delivery

**Files:** `api/send-sms.js`, `vite.config.js`, `src/pages/FindBloodPage.jsx`, `src/pages/DonorsPage.jsx`, `src/pages/DonorDetailPage.jsx`, `src/pages/RequestDetailPage.jsx`, `package.json`.

- [ ] Remove Twilio middleware, endpoint, dependency, and browser calls.
- [ ] Preserve in-app notifications and honest delivery status.

### Task 3: Versioned Supabase security baseline

**Files:** `supabase/migrations/<generated>_bconnect_security_baseline.sql`, `supabase/tests/security_baseline.sql`, `src/App.jsx`, donor/contact pages.

- [ ] Generate the migration filename with Supabase CLI.
- [ ] Create private/public profile boundaries, strict RLS, missing donation-request table, and indexes.
- [ ] Remove browser reads of full private profiles and direct donor-contact disclosure.

### Task 4: Emergency UX and accessibility

**Files:** `src/pages/HomePage.jsx`, `src/pages/RequestBloodPage.jsx`, `src/App.jsx`, `src/lib/utils.js`, `src/lib/validation.js`.

- [ ] Validate past request deadlines before submission.
- [ ] Add a clear sign-in-aware emergency path and emergency-services fallback.
- [ ] Remove fabricated Chennai location fallback and persisted exact coordinates.
- [ ] Correct labels and accessible names on priority controls.

### Task 5: Release operations and maintainability

**Files:** `README.md`, `vercel.json`, `docs/PILOT_RUNBOOK.md`, `docs/DATA_HANDLING.md`.

- [ ] Replace stale README and document local setup, migrations, and limits.
- [ ] Add Vercel security headers, CI, monitoring/incident responsibilities, and partner-pilot checklist.
- [ ] Run test, lint, build, and source-contract checks; inspect final diff.
