# B Connect single-partner pilot design

> **Historical (August 2026).** Superseded on 25 Nov 2026 by person-to-person requests (owner's decision). The hospital tables remain in the database, unused. See PROJECT_REPORT.md.

## Decision

The first production pilot has one verified hospital or blood-bank partner. It owns the coordinator queue and is the only actor allowed to review a request, assign a donor, confirm a match, fulfil/cancel a request, or release direct contact information. React route guards are presentation only; PostgreSQL RLS and column privileges enforce the boundary.

## Data and access model

- `pilot_organizations`: verified partner record. Authenticated users may read only verified directory data.
- `coordinator_memberships`: server-managed membership. A browser can read only its own active membership and cannot grant roles.
- `organization_applications`: an applicant can create/read only its own verification application. Review happens through a privileged operational workflow.
- `blood_requests`: requester creates a `DRAFT` request bound to the pilot organization. It moves through `DRAFT → REVIEWED → MATCHED → CONFIRMED → FULFILLED`, with `CANCELLED` allowed from any non-final state. Only an active coordinator can move a request beyond review or assign a donor.
- `request_consents`: requester-owned, append-only acceptance of the current consent statement before submission.
- `donor_eligibility_reviews`: partner-operations records, unavailable to browser writes. A donor must hold a current `APPROVED` review before a match can progress.
- `match_approvals`: protected partner approval tying a reviewed donor to one request. The transition guard rejects `MATCHED`, `CONFIRMED`, and `FULFILLED` without it.
- `contact_releases`: server-created, participant-readable contact record after coordinator approval. It is intentionally unavailable to ordinary browser writes.
- `request_audit_log`: trigger-written, append-only event log. It captures actor ID, status transitions, and event metadata without patient names, phones, addresses, or clinical notes.

## Safety and UX

The browser never decides eligibility, verifies a donor, awards points, records a donation, or sends SMS. The request flow requires consent, labels the service as non-emergency dispatch, and gives a hospital escalation instruction. Coordinator pages expose a narrow queue with explicit lifecycle actions and a visible audit trail. The app includes offline/low-data guidance, semantic status announcements, focus-visible controls, and English/Tamil pilot copy; full multilingual coverage remains a translation-review task with the partner.

## Deployment boundary

The database migration must be applied by the Supabase owner. A trusted server-side coordinator workflow, using a service-role secret outside the browser, provisions the first organization and coordinator membership and performs document review, donor-eligibility review, match approval, and contact-release creation. Do not expose these actions through the anon-key client.
