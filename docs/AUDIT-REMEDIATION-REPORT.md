# B Connect — Audit and Remediation Report

> **Historical (23 Nov 2026).** Counts and file names below describe the code at that date.

**Date:** 2026-11-23
**Scope:** Full source audit of the React/Vite frontend, Supabase migrations, deployment configuration, CI, and dependencies. Every issue below was fixed in this pass and verified by automated tests and/or a real browser session.

## Result at a glance

| Check | Before | After |
| --- | --- | --- |
| Lint (`eslint`) | Pass | Pass, 0 warnings |
| Automated tests | 4 (2 files) | **59** (8 files): unit, component, axe-core accessibility |
| Database behaviour tests | None | **58 checks** against a real Postgres (PGlite) running all migrations |
| Migration structure checks | Text tokens on 2 files | Filename rules, required and forbidden statements on all 3 files |
| Production build | Pass, one 491 kB JS chunk | Pass; app code 41 kB plus cached vendor chunks |
| `npm audit` | 8 vulnerabilities (5 high) | **0** |
| Browser walkthrough (desktop + 375 px mobile) | — | No console errors; contrast checks pass |

Run everything with `npm run check`.

## Issues found and fixed

### Critical / High

| # | Issue | Fix | Verified by |
| --- | --- | --- | --- |
| 1 | Emergency request submission sent `required_date`, a column the migrations neither create nor grant — **every request would fail**. | New typed `required_by timestamptz` column and the `create_pilot_request` RPC; the form sends an ISO instant. | DB test "RPC creates consent and request"; component test checks the RPC payload |
| 2 | Registration defaulted to `O+` plus Rh `+`, producing `O++`; the database accepted it and copied it into the donor directory, so those donors never matched O+ searches. | Single blood-group selector, empty by default, validated client-side; DB `CHECK` constraint; migration repairs existing `X++`/`X--` rows and clears other invalid values. | Unit tests, register component test, DB tests "O++ repaired", "profile rejects O++" |
| 3 | Donor directory showed unknown blood groups as **O+** (trigger used `coalesce(blood_group,'O+')`) — unsafe for transfusion matching. | Sync trigger now removes donors without a valid group from the directory; defaults to `O+` dropped. | DB test "unknown blood group hidden from directory" |
| 4 | Distance filter and "Approx. X km away" used `distance_km`, which is never loaded (`NaN`, "undefined km"). | Distance claims removed; search is by blood compatibility and city. | Component test asserts no "km away" text |
| 5 | Home "Search compatible donors" ignored its own blood group; Find Blood matched the **exact** group only, hiding compatible donors (e.g. O- for an A+ patient). | Find Blood reads `?group=`/`?city=` from the URL and filters by red-cell compatibility, exact group first. | Unit tests on compatibility; component test with `?group=A+` |
| 6 | Content-Security-Policy blocked `wss://*.supabase.co`, so **Realtime notifications could never connect** in production; it also blocked the Google Fonts the page loads. | CSP allows the Supabase websocket and Google Fonts; added HSTS, COOP, `object-src 'none'`, long-term caching for hashed assets. | Config review |
| 7 | Legacy helper `add_notification_policy.sql` lets any user forge notifications for others. | Moved all root SQL helpers to `supabase/legacy-sql/` with a do-not-run README; the remediation migration drops that policy and revokes browser inserts. | DB tests "legacy notification insert policy removed", "browser cannot insert notifications" |
| 8 | Consent row and request were two separate client inserts — a failure left orphan consents; no rate limiting or duplicate protection; direct API callers could bypass validation. | One `SECURITY DEFINER` RPC writes both in a single transaction, validates every field, enforces 5 requests/hour and 10-minute duplicate suppression, and is idempotent per key. Direct inserts revoked. | DB tests: idempotency, rate limit, duplicate, invalid input, "no orphan consent", "direct insert blocked" |

### Medium

| # | Issue | Fix |
| --- | --- | --- |
| 9 | "Available Later" filter could never match (directory only allows Available/Unavailable). | Option removed. |
| 10 | Notifications could not be marked read; the unread badge showed only for 8 seconds after a change. | Mark one/all as read (new column grant + RLS policy); persistent unread badge; relative timestamps instead of the missing `time` field. |
| 11 | Profile edits updated the screen before saving, didn't save the notes field, and said "saved locally" on failure. | Persist first, update from the returned row, keep the form open on failure with an honest message. |
| 12 | Load failures (directory, requests, notifications, coordinator queue) looked like valid empty lists. | Per-resource loading/error state with Retry everywhere. |
| 13 | Coordinator "Mark matched" offered even when the protected approvals don't exist. | New `coordinator_match_ready` RPC; button disabled with an explanation until approvals exist. |
| 14 | Request status trigger rejected *every* same-status update, so coordinators couldn't set `escalation_owner` or assign a donor even though those columns are granted (found by the new DB tests). | Trigger allows same-status edits on non-final requests; approval checks still enforced. |
| 15 | CI ran Node 20 while the locked Supabase client requires Node 22+. | CI on Node 22; `engines` declared. |
| 16 | Profile email could be set to any address by a direct API call. | `BEFORE INSERT/UPDATE` trigger copies the email from `auth.users`. |
| 17 | Directory exposed last-donation date to all members, contradicting the privacy notice. | Column-level grant hides it; projection no longer copies it. |
| 18 | Donors were listed in the directory automatically at registration. | Explicit opt-in checkbox; availability switch on the profile. |
| 19 | Sign-in raced the auth listener (could bounce to /login), awaited Supabase calls inside `onAuthStateChange` (known deadlock risk), and loaded everything twice on start. | Session applied once, deferred listener work, login waits for profile before redirecting and returns to the originally requested page. |
| 20 | Reverse-geocoding failures silently set the city to "Chennai". | Returns no city and tells the user. |
| 21 | Partner applications: no length limits, no double-submit protection, unlimited submissions. | Client + DB limits, submitting state, max 3 pending per applicant. |
| 22 | "Donors" page was actually a broken request board (fake "Accept & Donate", undefined requester names, wrong status labels). | Rebuilt as the pseudonymous donor directory grouped by blood type. |
| 23 | Realtime subscription errors were invisible and alert timers were never cleared. | Subscription status surfaced on Notifications; timers cleared on cleanup. |

### Low / UX / accessibility / performance

- **Accessibility:** form errors announced (`role="alert"`/`status`) and linked to fields with `aria-describedby`; focus moves to the first invalid field; labelled inputs on login/forgot/reset; location dialog is a real modal (focus trap, Escape, focus return); skip link; `aria-current` navigation; nested `<aside>` landmark and prohibited `aria-label` fixed (found by axe); low-contrast text raised to WCAG AA; reduced-motion support.
- **UX:** route changes now start at the top of the page; Tamil option moved to the Safety page (the only translated page) instead of a site-wide selector that changed nothing; removed fake "Remember me", "Continue with Phone" and photo-upload controls; removed unsupported "thousands of donors" claim; "Verified Donor" label only for reviewed donors; unknown blood group shown as "Not set", not "O+"; "My requests" linked from the dashboard and sidebar; requests show deadline and status timeline; registration reduced to 4 steps and no longer collects health status, emergency contacts or occupation that were silently discarded; donors must be 18+; passwords at least 8 characters everywhere; no automatic location prompt on first visit; Settings page now has working alert, location and logout controls; logout available on mobile; invalid Tailwind classes (`text-red-650` etc.) that broke active-link styling fixed.
- **Security hygiene:** login no longer shows Supabase setup instructions to end users; forgot-password no longer reveals whether an account exists; reset page detects an expired link; post-login redirect only accepts same-site paths.
- **Performance:** the 2.7 MB intro video no longer downloads for every loading overlay (CSS spinner); the 320 kB logo is replaced with 1–4 kB responsive WebP versions; the render-blocking Google Fonts stylesheet is replaced with a self-hosted Inter font (also removes a third-party request and its CSP allowance); vendor chunks split for caching; dead code removed (intro splash, mobile-frame simulator, unused auth layout).
- **SEO:** added `robots.txt` (the SPA rewrite was returning HTML for it).
- **Dependencies:** `npm audit fix` cleared all 8 advisories (Vite, Vitest, brace-expansion, js-yaml, zod, and others — all dev/build tooling).

## Test results (final run)

```
npm run lint           → 0 errors, 0 warnings
npm run test:run       → 8 files, 59 tests passed
npm run verify:migrations → 5 migrations verified
npm run test:db        → ALL DATABASE CHECKS PASSED (58 checks)
npm run build          → built successfully
npm audit              → found 0 vulnerabilities
```

Lighthouse 12.6.1 (mobile emulation, production build):

| Page | Performance | Accessibility | Best practices | SEO |
| --- | --- | --- | --- | --- |
| Before fixes (home) | 91 | 100 | 100 | 92 |
| Home | 96 | 100 | 100 | 100 |
| Login | 96 | 100 | 100 | 100 |
| Register | 95 | 100 | 100 | 100 |
| Safety | 94 | 100 | 100 | 100 |

The remaining performance hints are inherent rather than defects: ~300 ms for the app's own 37 kB stylesheet, and ~70 kB of Supabase client code (Realtime, Storage) that a given page does not call.

Browser walkthrough on the production build (`vite preview`): home, signed-out redirect and return, login, the request form validation path, full 4-step registration at 375 px (including under-18 rejection and custom state/city), dashboard, profile availability toggle, location dialog keyboard handling, Safety page, 404 — no console errors and no WCAG AA contrast failures on the pages checked.

## UI/UX redesign (2026-11-23)

Restyled as a standard, mobile-first service site using a BookMyShow-inspired palette: neutral white and light-grey surfaces, charcoal text (`#333333`), one strong brand red (`#DF1827`) for buttons, and a coral accent (`#F84464`) used only for highlights, icons and active-page underlines. Coral is 3.5:1 on white, so it is never used for small text. Tokens live in `tailwind.config.js`.

- **Navigation:** four items (Home, Find blood, Request blood, Dashboard). The separate Donors page was merged into *Find blood*: with no blood group chosen it shows available donors per group (tap to filter); once the patient's group is chosen it lists compatible donors. The old `/donors` link redirects there. *My requests* is merged into the Dashboard (the old `/requests` link redirects there). *Help & safety* moved into the account menu and a Settings section. Hospital links moved to the footer. On phones a bottom bar gives large touch targets, and the city selector collapses to an icon so the header fits a 360px screen.
- **Emergency access:** a thin dark strip on every page with tap-to-call **112** and **108** (ambulance).
- **Home:** one task-focused screen with big blood-group buttons, an optional city, a Find donors button, two actions (Request blood / Become a donor) and a three-step "How it works". The compatibility chart and NBTC donor-eligibility guide moved to Help & safety.
- **Dashboard:** greeting, four quick-action tiles, the full request list with status timelines, a donor-status card and emergency numbers.
- **Request form:** four numbered sections (Patient, Hospital, Needed by, Partner and consent) with a "What happens next" side panel.
- **Fixes found while testing:** a duplicate "Other" state in the location data (React key error, and "Other" could be saved as a state); `#section` links did not scroll on lazily loaded pages; two contrast failures (footer logo, availability switch); and the logo's alt text repeated the adjacent brand name.

Checked on the running app as a signed-in user: all 13 pages render at 375px without horizontal scrolling, and the contrast scan of 11 pages finds no AA failures. Lighthouse (mobile, production build): Performance 95–96, Accessibility 100, Best Practices 100, SEO 100, CLS 0.

## Live database (applied 2026-11-23)

The live B-Connect project (`kkcwwbcmgvgmywsrvysj`, flashbytes.dev) was inspected read-only first: it had **no tables, no functions, no policies, no users and no migration history**, so no existing data could be affected. With the owner's approval, all migrations were applied through the dashboard SQL editor in one transaction (script verified by SHA-256 against the files tested locally) and recorded in `supabase_migrations.schema_migrations`, so a later `supabase db push` will not re-run them:

`20260814163946_bconnect_security_baseline`, `20260814172516_pilot_coordination`, `20261123120000_audit_remediation`, `20261123130000_foreign_key_indexes` (added after the live Performance Advisor reported 19 foreign keys without indexes), and `20261123140000_directory_opt_in` (added after the signed-in smoke test below found that donors who opted out of the directory were still readable through the API).

Live verification (read-only queries on the project):

| Check | Result |
| --- | --- |
| Public tables / tables without RLS | 14 / none |
| RLS policies | 21 |
| Browser can insert requests, consents, or notifications directly | No (all three) |
| Browser can mark own notifications read | Yes (column grant + policy) |
| Directory exposes last-donation date | No |
| `create_pilot_request` executable by signed-in users / by anonymous | Yes / No |
| Typed `required_by` column, blood-group constraint | Present |
| Notifications in the Realtime publication | Yes |
| Supabase Security Advisor | 0 errors. 2 warnings: signed-in users can run the two `SECURITY DEFINER` RPCs, which is intended because they are the only write/readiness paths and check `auth.uid()` themselves. 2 notes: `donor_eligibility_reviews` and `match_approvals` have RLS on with no browser policy, which is intended (server-only tables, deny by default). |
| Supabase Performance Advisor | 0 errors, 0 warnings, 0 unindexed foreign keys. The remaining "unused index" notes are expected on a database that has not served traffic yet. |

Live Auth configuration found during the check:

- **Google provider disabled.** (Updated 2026-11-24) The login page always shows "Continue with Google" and asks Supabase at click time whether the Google provider is on; while it is off, the user is told to use email instead of being sent to a failing Google page. `VITE_ENABLE_GOOGLE_AUTH` is no longer used.
- **Confirm email: on.** Registration already tells users to confirm by email before logging in.
- **Site URL was `http://localhost:3000` with no redirect URLs allowed**, so confirmation and password-reset emails pointed at an address the app does not use. The site currently runs locally, so, with the owner's approval, the Site URL is now `http://localhost:5173` and redirects are allowed for `http://localhost:5173/**` and `http://localhost:4173/**`.

The local app is connected to the live project through a git-ignored `.env` (project URL and public anon key, with Google off). Running `npm run dev` against the live project: login, register and reset-password load with no preview-mode warning and no Google button; a signed-out page load makes no failing requests. An anonymous client is denied access to profiles, the donor directory and partner organizations, cannot insert notifications, and cannot call `create_pilot_request` (all "permission denied").


## Signed-in smoke test on the live project

`scripts/live-smoke-test.sql` runs the signed-in user journeys inside the live database as three throwaway identities (donor, requester, coordinator) and a temporary verified hospital. It switches to the real `authenticated` role with each user's JWT claims, so row-level security and grants apply exactly as they do for the app, and it ends in `ROLLBACK`, so nothing is kept. Rehearsed on PGlite, then run on the live project with the owner's approval: **19 of 19 checks passed**, and a follow-up read-only query confirmed 0 users, profiles, requests, consents, notifications, organizations, and audit rows remained.

The checks cover: profile email bound to the signed-in identity; `O++` rejected; the directory lists opted-in donors and hides opted-out ones and donation dates; no reading of other profiles; request creation through the atomic RPC, idempotent retry, and direct inserts blocked; requesters see only their own requests; the coordinator sees the partner queue and can review, while matching stays blocked without protected approvals; notifications reach only their owner, can be marked read, and cannot be forged.

The first rehearsal found the directory opt-in leak fixed by `20261123140000_directory_opt_in`. It is also covered by `npm run test:db`.

## What still requires the project owner

1. **When the site is deployed:** add the production address to Supabase → Authentication → URL Configuration (Site URL plus `<production>/**` in the redirect list), and set `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` in the hosting environment. Nothing is deployed today; the site runs locally.
2. **Browser sign-up with a real inbox:** the database side of every signed-in journey is verified above. What remains untested is the email-confirmation round trip through a real inbox, because entering a password into the live sign-up form has to be done by a person. Register once at `http://localhost:5173/register` to confirm the email arrives and its link opens the local site.
3. **Provision the real partner:** requests can only be created once a verified partner organization and its coordinator membership exist (server-side, per `docs/OPERATIONS.md`). The live database currently has none.
4. The project folder is not a Git repository, so changes are not committed; consider initialising Git.
