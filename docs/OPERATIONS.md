# B Connect operations and pilot gate

## Security boundary

- The browser uses the Supabase anon key only. Never commit a service-role key.
- `profiles` is private to the account owner. `donor_directory` is the only donor-discovery source and contains no contact details, email, address, date of birth, or medical notes.
- The browser cannot send SMS, mutate verification/admin status, award points, or write donation history/notifications.
- Coordinator and SMS automation must be implemented as authenticated, rate-limited server-side workflows after a verified blood-bank partner is onboarded.

## Database deployment

1. Review `supabase/migrations/20260814163946_bconnect_security_baseline.sql` with the Supabase project owner.
2. Authenticate and link the intended project: `supabase login` then `supabase link --project-ref slrzhlguaqomsuiyefag`.
3. Apply only through the migration history: `supabase db push`.
4. In Supabase Dashboard, confirm `donor_directory` is available to the Data API for authenticated users and that `profiles` is not exposed to anonymous users.
5. Test with two ordinary accounts: account A can read/update only its own profile; account B cannot query A's profile; both can read only the safe donor directory; a donation request is visible only to its requester and donor.

The migration is intentionally not applied automatically by this repository because it changes the hosted database's authorization boundary.

## Pilot readiness checklist

Before any public launch, onboard exactly one verified hospital or blood-bank partner and named coordinators. Confirm their escalation path, consent language, match-verification procedure, incident contact, data-retention policy, and a rollback/incident response owner. Run a controlled pilot with real coordinators; do not rely on client-side matching or direct contact disclosure.

## Pilot partner provisioning

1. A hospital or blood-bank representative submits `/partner-apply` with only organization identity and registration reference.
2. The operator reviews documents through the protected operational channel; never accept patient, donor, or clinical documents through the public app form.
3. The operator creates one `pilot_organizations` row with `VERIFIED` status and provisions named `coordinator_memberships` through a trusted server-side workflow.
4. The protected workflow records a current partner `APPROVED` eligibility review and `APPROVED` match for the assigned donor; the database rejects matching without both records. Coordinators then move requests through `REVIEWED`, `MATCHED`, `CONFIRMED`, and `FULFILLED` or `CANCELLED`.
5. Only the protected server-side workflow may create a `contact_releases` record after consent and coordinator approval. Review `request_audit_log` during every incident review.

Do not create coordinator membership rows, approve partner applications, upload documents, or release phone numbers from the anon-key client.

## Local quality checks

```bash
npm install
npm run check
```

Run `npm audit` separately and triage dependency findings before a public release.

## Observability and incident handling

Before the pilot, connect a managed error-monitoring service to the production frontend and a separate protected log sink for coordinator/server workflows. Capture only event names, timestamps, route identifiers, request IDs, and redacted error classes—never patient details, contact details, access tokens, or free-text coordination notes. Alert the named incident owner on authentication failures, RLS denials, coordinator workflow errors, and failed migration/deployment checks.
