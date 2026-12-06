# B Connect Product Roadmap Checklist

> **Historical (August 2026).** This checklist was written for the hospital-partner model. On 25 Nov 2026 the owner switched B Connect to person-to-person requests, and the work moved to `main`; the hardened branch mentioned below (`codex/bconnect-production-foundation`) is merged into `main`. For the current state and open items see PROJECT_REPORT.md §13 and docs/OPERATIONS.md ("Before inviting real users").

This checklist is the release gate for B Connect. A checked item has source or hosted evidence; an unchecked item is not a launch claim.

## Current delivery boundary

- The legacy `main` checkout and port `5173` must not be deployed publicly.
- The hardened implementation lives on `codex/bconnect-production-foundation` until it is reviewed and merged.
- The Supabase project owner must apply migrations and provision partner operations. The browser anon key cannot perform those actions.

## Phase 0 — Establish the verified pilot baseline

- [ ] Confirm the Supabase SQL Editor is connected to the intended project.
- [ ] Apply `20260814163946_bconnect_security_baseline.sql`.
- [ ] Apply `20260814172516_pilot_coordination.sql`.
- [ ] Verify the five pilot tables with `to_regclass`, RLS policies, and Data API visibility.
- [x] Verify the hardened branch passes lint, tests, build, and an HTTP smoke test. (2026-08-19: lint, 4 Vitest tests, Vite production build, and HTTP 200 on port 5174.)
- [ ] Merge/deploy only the reviewed hardened branch; do not deploy legacy `main`.

## Phase 1 — Remove unsafe public workflow

- [x] Delete the unauthenticated SMS endpoint and all browser SMS calls.
- [x] Restrict the browser to `donor_directory`; never fetch `profiles.*` for donor discovery.
- [x] Remove direct contact details, direct donation requests, browser rewards, donation history writes, and client-side admin authority.
- [x] Require consent and submit every public request as `DRAFT` to a verified partner.
- [x] Replace fabricated public statistics with verified partner-operated metrics only.

## Phase 2 — Build real partner operations

- [ ] Create a protected server-side provisioning workflow for verified organizations and coordinator memberships.
- [ ] Create a protected eligibility-review and match-approval workflow.
- [ ] Enforce `DRAFT → REVIEWED → MATCHED → CONFIRMED → FULFILLED/CANCELLED` through the database.
- [ ] Release contact data only by protected workflow after approval and consent.
- [ ] Review immutable audit events and define an incident owner.

## Phase 3 — Make the participant experience safe and accessible

- [x] Publish consent, privacy, terms, safety, and non-dispatch pages.
- [x] Add request-status timelines and clear empty, error, and offline states.
- [x] Validate forms before submission and never persist exact location in browser storage.
- [ ] Provide English and partner-reviewed Tamil content; schedule Hindi and further languages after pilot validation.
- [ ] Complete keyboard and screen-reader checks against WCAG 2.2 AA.

## Phase 4 — Operate and observe the pilot

- [ ] Add a production error-monitoring sink that redacts PII.
- [ ] Set retention, deletion, account-recovery, backup, and incident-response procedures with the partner.
- [x] Add CI gates for lint, tests, build, and migration review.
- [ ] Test access with requester, donor, coordinator, and unauthorized accounts.
- [ ] Measure partner-owned metrics: review time, match time, fulfilled requests, cancellations, and incidents.

## Phase 5 — Controlled expansion

- [ ] Complete a one-city, one-partner pilot with weekly safety reviews.
- [ ] Expand only after partner sign-off and stable operational metrics.
- [ ] Create a separate local partner, legal, language, retention, and escalation playbook for every new state or country.

## Non-negotiable launch rule

No public launch occurs while direct donor contact, open SMS, browser-managed roles/rewards, missing consent, or unverified clinical/partner operations remain available.
