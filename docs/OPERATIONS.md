# B Connect operations

Last updated 2026-12-07. Live project: Supabase `kkcwwbcmgvgmywsrvysj`
(flashbytes.dev organization), site https://b-connects.vercel.app.

## Security boundary

- The browser uses the Supabase anon key only. Never commit a service-role key.
- `profiles` is private to the account owner. `donor_directory` is the only donor-discovery source and contains no contact details, email, address, date of birth, or medical notes.
- The browser cannot mutate verification/admin status, award points, write donation history, or create notifications (it may only mark its own notifications as read). Requests, answers, chat, blocks and reports change only through database functions.
- The two server functions (`/api/chatbot`, `/api/emergency-notify`) hold the Gemini and Twilio keys. Each checks the caller's Supabase session with the anon key and calls the database **as that member** (never with a service-role key); their daily and hourly limits live in the database (migration 14).

## Database deployment

1. Every change is a new file in `supabase/migrations/` (see CLAUDE.md, "Database change workflow"). Run `npm run test:db` and `npm run test:all-in-one` first; they apply the migrations to an in-memory Postgres and check the RLS, grants and RPCs as real users.
2. All 15 migrations are applied to the live project and recorded in `supabase_migrations.schema_migrations`: 1–5 on 2026-11-23, 6 on 2026-11-24, 7–13 on 2026-11-25/26, 14 on 2026-12-06, 15 on 2026-12-07. Migration 16 is **not applied yet** (see below).
3. Apply only with the owner's approval, either with `supabase link --project-ref kkcwwbcmgvgmywsrvysj` + `supabase db push`, or by pasting the file into the dashboard SQL editor wrapped in `begin; … commit;` together with an insert into `supabase_migrations.schema_migrations` (version, name, statements). The editor warns about a "destructive operation" whenever a file drops and recreates a policy or trigger; that is expected for these re-runnable files.
4. Then run the live smoke test (below) and check Supabase → Advisors (Security and Performance).
5. Never run the scripts in `supabase/legacy-sql/`.

### Migration 7: privacy rights and coordinator two-step login (applied 2026-11-25)

`20261124150000_privacy_rights_and_mfa.sql` adds `export_my_data()`, `delete_my_account()`, `is_active_coordinator()` and `session_meets_mfa()`. Every coordinator policy needs a two-step session (`aal2`), and a restrictive policy on every user-data table means an account with an authenticator app can do nothing with its password alone (accounts without two-step are unaffected).

### Migration 8: person-to-person requests (applied 2026-11-25)

`20261125100000_person_to_person_requests.sql` replaces hospital approval with direct requests (owner's decision, 2026-11-25). It adds columns to `profiles`, `donation_requests` and `notifications`, three tables (`donation_messages`, `user_blocks`, `abuse_reports`) and ten functions; nothing is dropped. Smoke checks 29–33 cover requests, contacts and chat.

**Reports.** Members can report each other; review them in the SQL editor with `select * from public.abuse_reports order by created_at desc;`. For payment offers or harassment, suspend the account in Supabase Auth.

### Migration 9: security-review fixes (applied 2026-11-25)

`20261125120000_p2p_review_fixes.sql` changes four functions only: a blocked member gets the same answer as for an unlisted donor; a report may name only a request between the two people; contact details and chat close 7 days after the time the blood was needed.

### Migrations 10–13 (applied 2026-11-25/26)

Directory names (10–12: the person's full name, whitespace normalised, cut at 60 characters) and `profile_is_complete()` (13): the donor list and every request/chat function stay closed until a profile has blood group, phone, date of birth and city.

### Migration 14: AI quota, SMS claim, adults only (applied 2026-12-06)

`20261206100000_ai_quota_alerts_adult_check.sql`:

- `ai_usage` (one counter per member per India day; no browser access) and `consume_ai_quota(p_daily_limit)`, called by `/api/chatbot` before each paid Gemini call.
- `donation_requests.alerted_at` and `claim_emergency_alert(p_request_id)`, called by `/api/emergency-notify` before each SMS: only the requester, only a `PENDING` request under 15 minutes old, at most one SMS per member per hour.
- Trigger `profiles_enforce_adult_date_of_birth`: a date of birth must give an age from 18 to 100 (India date); an empty date stays allowed. The app shows "Donors must be at least 18 years old." for error code 23514.

Smoke checks 35–36 cover it.

### Migration 16: more requests at once (not applied yet)

`20261208100000_more_requests_at_once.sql` replaces `send_donation_request` with the same checks and higher limits: up to **30 requests waiting** for an answer and **50 a day** per member (was 3 and 5), so a member can ask as many donors as a patient needs. Duplicates to the same donor, self-requests, unlisted donors, the advisory lock and the idempotency key are unchanged. It only loosens limits, so it can be applied before or after the app deploy; until it is applied the live database still stops a member at 3 waiting requests. Apply with the owner's approval, then run the live smoke test.

### Migration 15: phone numbers and addresses encrypted (applied 2026-12-07)

`20261207100000_encrypt_contact_details.sql`:

- **What changes.** `profiles.phone_enc` and `profiles.address_enc` hold AES-256 ciphertext (pgcrypto, `extensions` schema). Two triggers encrypt whatever is written to `phone_number` / `address_line1` and leave those plain columns empty. Existing values are encrypted when the migration runs.
- **The key.** 32 random bytes, created by the migration itself inside Supabase Vault as the secret `bconnect_contact_key`. It never appears in the repo, the browser or Vercel.
- **Who can read them.** The browser can no longer select the columns. Only database functions decrypt: `get_my_contact_details()` (the owner, two-step checked), `get_donation_contacts()` (the other person on an accepted request, address only if shared) and `export_my_data()`.
- **Sign-up metadata.** The sign-up form passes the phone in `auth.users` metadata; the trigger removes that plain copy once the profile exists.
- **What it protects against.** Leaked backups or dumps, a mistaken column grant, logs and screenshots of table data. It does **not** stop someone with SQL-editor or service-role access, who can call the decrypt path.

**Back up the key right after applying**, and keep it offline (password manager or printed, not in the repo or chat). Losing it makes every phone number and address unreadable for good:
`select decrypted_secret from vault.decrypted_secrets where name = 'bconnect_contact_key';`

To restore it on a new project, create the same secret before restoring the data: `select vault.create_secret('<saved key>', 'bconnect_contact_key', 'B Connect contact key');`. Never rotate it by hand: a new key cannot read values written with the old one.

**Order matters: deploy first, migrate second.** The current app code works before and after this migration, but an older deployment asks the database for the plain columns and gets "permission denied" once they are closed. So: push the code, wait until the new Vercel deployment is live, then apply the migration in the SQL editor (wrapped in `begin; … commit;` with the `schema_migrations` insert, see step 3 above), run the live smoke test (check 37 confirms the encryption and that the browser role cannot read the columns), and back up the key.

Legacy note: `contact_releases.requester_phone` / `donor_phone` (old hospital model) stay plain text; the table is empty on live and unused.

## Live smoke test

After any migration, paste `scripts/live-smoke-test.sql` into the Supabase SQL editor and run it. It creates throwaway users inside one transaction that ends in `ROLLBACK` (nothing is kept) and records PASS/FAIL for **37 checks** (37 needs migration 15). Last run: 2026-12-07 after migration 15, **37 / 37 PASS**, and afterwards 0 test users and 0 test organisations on the live project.

The dashboard shows only the result of the last statement. To see every check in one message, replace the final `select name, current_setting(…)` with a `do` block that gathers the same values with `string_agg` and ends in `raise exception 'SMOKE RESULTS: %', …;`. The exception also rolls everything back.

## One-file alternative

For a new Supabase project, or to repair one by hand, paste `supabase/supabase_all_in_one.sql` into the SQL editor and run it.

- **Safe on any project at or before this state.** It creates what is missing and updates functions, triggers and policies in place. It never deletes data, and it runs in one transaction.
- **Checks itself.** The last statement returns a summary, which should read: 18 tables, 18 with RLS, 40 policies, 36 functions, 11 triggers, Realtime on for notifications, 0 anonymous grants, no unexpected policies.
- **Possible dashboard warnings.** The editor may show a "destructive operation" or "tables without RLS" dialog. The script enables RLS on every table it creates, so it is safe to run as written ("Run query").
- **Older databases.** A database that predates the migrations (for example with "O++" blood groups) needs the migrations, which include one-off data repairs, rather than this file.

## B Connect Assist (AI) operations

- **Turning it on.** Apply migration 14 first, then add `GEMINI_API_KEY` and `GEMINI_MODEL` in Vercel (Production and Preview, no `VITE_` prefix) and redeploy. Without the key the assistant's buttons still work and typed questions get a short "can't answer just now" reply.
- **Limits.** 60 typed questions per member per day (database), 8 a minute per member and 120 a minute per IP (memory, per instance). Change the daily number in `server/chatbotService.js` (`DAILY_AI_QUESTIONS`).
- **Usage.** `select day, count(*) as members, sum(count) as questions from public.ai_usage group by day order by day desc;` in the SQL editor.
- **Errors.** Vercel → Project → Logs, filtered to `/api/chatbot`. A `503` with the log line "AI quota check failed" means the quota function is missing (migration 14) or Supabase is unreachable; a `502` with "Gemini request failed with HTTP …" means Gemini refused the call (key, model name or billing), and a `502` without it means the call timed out (10 s) or could not connect.

## Emergency SMS operations

- Add the four `TWILIO_*` values in Vercel and redeploy. Without them, emergency requests still go to donors and no SMS is sent.
- One SMS per member per hour, only for their own waiting request made in the last 15 minutes. The message is built from the stored request (blood group, units, hospital, city); it never contains a phone number.
- Check `select id, requester_id, created_at, alerted_at from public.donation_requests where alerted_at is not null order by alerted_at desc limit 20;` to see recent alerts.

## Test accounts on the live project

Do not create accounts or requests on the live project for testing; use the smoke test or the e2e suite (fake Supabase). One agent test account, "Claude" (created 2026-12-06 by the owner), exists and was set to `Unavailable` on 2026-12-06 so it never appears in Find blood. To hide any other test profile the same way:
`update public.profiles set availability = 'Unavailable' where id = '<user id>';` (the directory trigger updates the listing).

## Privacy requests and two-step resets

- **Data export and deletion** are self-service in Settings → Your data. Deletion is refused while the person has a request in progress, is the matched donor of one, or is an active coordinator: close the request or revoke the membership first, then ask them to retry. Deleting an account also removes its `ai_usage` rows.
- **Deletion after a partner reviewed a request** (legacy hospital model) is refused on purpose, so the partner's audit trail is never erased by self-service. Handle these by hand: anonymise the person's fields, then delete the account.
- **Lost authenticator app.** After confirming the person's identity out of band, the project owner removes their factor in the SQL editor: `delete from auth.mfa_factors where user_id = '<user id>';` They can then log in with their password and set up a new app.

## Auth configuration

Supabase → Authentication → URL Configuration: Site URL `https://b-connects.vercel.app`, with redirects for it and for `http://localhost:5173/**` and `http://localhost:4173/**` (local development). Google sign-in uses the OAuth client "B Connect web". Recommended: Providers → Email → "Secure password change" and leaked-password protection on. CAPTCHA stays off until the Turnstile site key is live in Vercel (see docs/DEPLOY-VERCEL.md).

## Content Security Policy

`vercel.json` allows API and Realtime connections only to `kkcwwbcmgvgmywsrvysj.supabase.co` (not every `*.supabase.co`), so injected script could not send a session to another Supabase project. The assistant calls its own `/api` functions (same origin), so Gemini and Twilio never appear in the CSP. If the app moves to a different Supabase project, update both `connect-src` entries together with `VITE_SUPABASE_URL`, or every request will be blocked.

## Before inviting real users

- **Support contact.** Several pages tell people to "contact B Connect support", but no address exists yet. Add one (footer, Privacy, Safety, two-step help); the DPDP Act also expects a named contact for complaints.
- **Tamil review** by a native speaker.
- **Error monitoring** for the front end and the two server functions (redacted: event names, routes and error classes only — never patient details, contact details or tokens), with an alert to a named incident owner.
- **Real-inbox check** of the confirmation and password-reset emails.
- Run `npm audit` (0 vulnerabilities on 2026-12-06) and the Supabase advisors.

## Legacy hospital model

From August to 25 Nov 2026 requests went through a verified hospital or blood-bank partner (`pilot_organizations`, `coordinator_memberships`, `match_approvals`, `contact_releases`, `blood_requests`). The owner replaced this with person-to-person requests on 2026-11-25. The tables, policies and `create_pilot_request` stay in the database but nothing in the app uses them; do not provision partners or coordinators.

## Local quality checks

```bash
npm install
npm run check      # lint, translations, tests, migration and Vercel checks, DB suites, build
npm run test:e2e   # browser tests on the production build, fake Supabase
```
