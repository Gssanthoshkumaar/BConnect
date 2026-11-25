# B Connect operations and pilot gate

## Security boundary

- The browser uses the Supabase anon key only. Never commit a service-role key.
- `profiles` is private to the account owner. `donor_directory` is the only donor-discovery source and contains no contact details, email, address, date of birth, or medical notes.
- The browser cannot send SMS, mutate verification/admin status, award points, write donation history, or create notifications (it may only mark its own notifications as read).
- Coordinator and SMS automation must be implemented as authenticated, rate-limited server-side workflows after a verified blood-bank partner is onboarded.

## Database deployment

1. Review every file in `supabase/migrations/` with the Supabase project owner (baseline, pilot coordination, and `20261123120000_audit_remediation.sql`). Run `npm run test:db` first; it applies them to a local in-memory Postgres and checks the RLS, grants and RPCs.
2. Authenticate and link the intended project: `supabase login` then `supabase link --project-ref kkcwwbcmgvgmywsrvysj` (the B-Connect project in the flashbytes.dev organization; migrations 1–5 were applied there on 2026-11-23 and `20261124100000_second_pass_hardening.sql` on 2026-11-24; all six are recorded in its migration history).
3. Apply only through the migration history: `supabase db push`. Never run the scripts in `supabase/legacy-sql/`. If any were run by hand in the past, the remediation migration drops their permissive policies and revokes the browser grants.
   The remediation migration revokes direct browser inserts into `blood_requests`/`request_consents`; deploy the matching frontend (which calls the `create_pilot_request` RPC) at the same time.
4. In Supabase Dashboard, confirm `donor_directory` is available to the Data API for authenticated users and that `profiles` is not exposed to anonymous users.
5. Test with two ordinary accounts: account A can read/update only its own profile; account B cannot query A's profile; both can read only the safe donor directory; a donation request is visible only to its requester and donor.

The migration is intentionally not applied automatically by this repository because it changes the hosted database's authorization boundary.

### Migration 7: privacy rights and coordinator two-step login (applied 2026-11-25)

`20261124150000_privacy_rights_and_mfa.sql` adds `export_my_data()`, `delete_my_account()`, `is_active_coordinator()` and `session_meets_mfa()`. It makes every coordinator policy and check require a two-step session (`aal2`), and adds a restrictive policy on every user-data table so that an account with an authenticator app can do nothing with its password alone (accounts without two-step are unaffected). Before applying it with the owner's approval:

1. Make sure each coordinator has set up two-step verification in Settings (or will right after), because their queue is hidden until they do.
2. Deploy the matching frontend at the same time (it shows the two-step setup screen to coordinators).
3. Apply, then run `scripts/live-smoke-test.sql`; checks 25–28 cover the new rules (it ends in ROLLBACK).

### Migration 8: person-to-person requests (applied 2026-11-25)

`20261125100000_person_to_person_requests.sql` replaces hospital approval with direct requests (owner's decision, 2026-11-25). Apply it **after** migration 7 and together with the matching front end, then run `scripts/live-smoke-test.sql` (checks 29–33 cover requests, contacts and chat; it ends in ROLLBACK). It adds columns to `profiles`, `donation_requests` and `notifications`, three tables (`donation_messages`, `user_blocks`, `abuse_reports`) and ten functions; nothing is dropped.

**Reports.** Members can report each other; review them in the SQL editor with `select * from public.abuse_reports order by created_at desc;`. For payment offers or harassment, suspend the account in Supabase Auth.

### Migration 9: security-review fixes (applied 2026-11-25)

`20261125120000_p2p_review_fixes.sql` changes four functions only (no tables): a blocked member gets the same answer as for an unlisted donor; a report may name only a request between the two people; contact details and chat close 7 days after the time the blood was needed. Apply after migration 8, then run the smoke test.

## Privacy requests and two-step resets

- **Data export and deletion** are self-service in Settings → Your data. Deletion is refused while the person has a request in progress, is the matched donor of one, or is an active coordinator: close the request or revoke the membership first, then ask them to retry.
- **Deletion after a partner reviewed a request** is refused on purpose, so the partner's audit trail, approvals and released contacts are never erased by self-service. Handle these by hand with the partner: decide what the partner must keep, then (with the service role) anonymise the requester's personal fields and delete the account.
- **Lost authenticator app.** After confirming the person's identity out of band, the project owner removes their factor in the SQL editor: `delete from auth.mfa_factors where user_id = '<user id>';` They can then log in with their password and set up a new app. Coordinators must set it up again before their queue reappears.

## One-file alternative

For a new Supabase project, or to repair one by hand, paste `supabase/supabase_all_in_one.sql` into the SQL Editor and run it.
- **Safe on any project at or before this state.** It creates what is missing and updates functions, triggers and policies in place (`CREATE OR REPLACE`, `ALTER POLICY`). It never drops or deletes, and it runs in one transaction.
- **Checks itself.** The last statement returns a summary, which should read: 14 tables, 14 with RLS, 21 policies, 12 functions, 8 triggers, Realtime on, 0 anonymous grants, no unexpected policies.
- **Possible dashboard warnings.** The editor may show a "destructive operation" or "tables without RLS" dialog. The only DELETE is inside a function body and isn't run by the script, and the script enables RLS on every table it creates, so it is safe to run it as written ("Run query" / "Run without RLS").
- **Line endings.** On the live project it changes nothing except rewriting function bodies with identical code; only the line endings may differ.
- **Older databases.** A database that predates the migrations (for example with "O++" blood groups) needs the migrations, which include one-off data repairs, rather than this file.

## Live smoke test

After any migration, paste `scripts/live-smoke-test.sql` into the Supabase SQL editor and run it (24 checks; last run 2026-11-24, 24/24 PASS). It exercises the signed-in journeys as throwaway users inside a transaction that ends in `ROLLBACK` (nothing is kept) and returns one PASS/FAIL row per check.

## Auth URL configuration

Supabase → Authentication → URL Configuration currently has Site URL `http://localhost:5173` and redirects `http://localhost:5173/**` and `http://localhost:4173/**` (local development). When the site is deployed, set the Site URL to the production address and add `<production>/**` to the redirect list, otherwise confirmation and password-reset emails will send users to localhost.

Also turn on Supabase → Authentication → Providers → Email → "Secure password change". The reset page only opens from a real reset link, but `updateUser({ password })` itself works from any session; that setting makes the server ask for recent sign-in.

## Content Security Policy

`vercel.json` allows API and Realtime connections only to `kkcwwbcmgvgmywsrvysj.supabase.co` (not every `*.supabase.co`), so injected script could not send a session to another Supabase project. If the app moves to a different Supabase project, update both `connect-src` entries together with `VITE_SUPABASE_URL`, or every request will be blocked.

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
