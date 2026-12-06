# B Connect Production Foundation Specification

> **Historical (August 2026).** Kept for the record; the current design is in PROJECT_REPORT.md and CLAUDE.md.

## Goal

Make the existing React and Supabase prototype safe to continue toward a verified blood-donation-coordination pilot. This work does not authorise a public launch, live schema deployment, clinical screening, or an external pilot.

## Required outcomes

- Remove the open browser-callable SMS path and all client calls to it.
- Store a reviewed hardening migration in `supabase/migrations/`.
- Prevent public PII reads and client-side privilege escalation in the migration design.
- Create the missing `donation_requests` table in that migration and align its columns with the client.
- Keep donor contact details out of directory reads and replace direct contact disclosure with in-app requests.
- Make public emergency entry clear, without falsely implying a completed request before authentication.
- Add runnable unit tests, a working lint command, CI, production headers, and accurate operational documentation.

## Global constraints

- Never expose a service-role key or Twilio credentials to the browser.
- Do not deploy or apply hosted Supabase changes with the supplied anon key.
- The pilot requires a verified hospital or blood-bank partner and coordinator approval before real users are invited.
- Database access control is enforced by RLS and server-side functions, never React route guards.
