# B Connect — Second-Pass Audit Report

> **Historical (24 Nov 2026).** Counts and file names below describe the code at that date; see PROJECT_REPORT.md for the current state.

**Date:** 2026-11-24
**Scope:** the whole website and codebase after the 2026-11-23 remediation and redesign: front end (React 19 / Vite 6), Supabase migrations and live configuration, deployment headers, assets, tests and dependencies.
**Method:**
- An independent security review of the final database state and the front end.
- An independent bug, quality and performance review.
- A route-by-route walkthrough of the running site at 375 px.
- Read-only queries against the live project.

Each reported finding was checked against the code before it was fixed. Each fix was covered by a test or checked in the browser.

## Result at a glance

| Check | Before this pass | After |
| --- | --- | --- |
| Front-end tests (Vitest, jsdom, axe-core) | 60 | **70** (9 files) |
| Database checks (PGlite running all migrations) | 58 | **74** |
| Migration verifier | 5 files | **6 files** |
| Lint | Clean | Clean |
| `npm audit` | 0 vulnerabilities | **0** |
| Size of the deployed site (`dist/`) | 4.3 MB | **1.0 MB** |
| Time to first content (dev server, signed in) | Home 1.24 s, Dashboard 2.00 s, Find blood 1.92 s | **0.66 s, 0.49 s, 0.67 s** |
| Lighthouse mobile (Home, Login, Safety) | 95–96 / 100 / 100 / 100 | **96 / 100 / 100 / 100** (CLS 0, TBT ≤ 40 ms) |
| Author names in the shipped bundle | — | 0 files |

Run everything with `npm run check`.

## Security findings and fixes

**Nothing high-severity was found.** Confirmed in the final state:
- Row-level security (RLS) is on for all 14 tables, and every anonymous grant is revoked.
- Profile personal data is readable only by its owner.
- Every `SECURITY DEFINER` function pins `search_path`.
- Realtime publishes only `notifications`, which RLS restricts to the owner.
- The front end has no unsafe HTML or URL injection, and the login redirect is same-origin only.

| # | Severity | Finding | Fix | Verified by |
| --- | --- | --- | --- | --- |
| S1 | Medium | A donor could edit their own blood group through the API and keep the "Partner reviewed" badge, so the directory showed a self-declared group as verified. | Trigger `profiles_reset_verification` clears `verified` when users change their own blood group or date of birth. Operator corrections keep it. | DB checks "self-edited blood group loses partner-reviewed flag" and "operator correction keeps verification" |
| S2 | Low | The reset-password page accepted **any** signed-in session, so anyone at an unlocked device could set a new password without the old one. | `supabaseClient.js` records the `PASSWORD_RECOVERY` event at start-up. The form opens only from a real reset link and closes once used. | Browser: a signed-in user without a link sees "This reset link is missing or has expired" and no form |
| S3 | Low | Expired contact releases (phone numbers) stayed readable indefinitely. | The read policy now also requires `expires_at is null or expires_at > now()`. | DB check "expired contact release hidden, current one visible" |
| S4 | Low | Partner applicants could fill in review fields (`reviewed_by`, `reviewed_at`) themselves. | The INSERT grant is limited to the six form columns. | DB checks "applicant cannot set review fields" and "applicant can still submit" |
| S5 | Low | The 5-requests-per-hour limit and the 3-pending-applications cap could be bypassed with parallel calls. | A per-user `pg_advisory_xact_lock` and a re-count at insert time: new trigger `blood_requests_rate_limit` and the updated cap function. | DB check "rate limit also enforced at insert time" |
| S6 | Low | Workflow timestamps (`reviewed_at` … `cancelled_at`) came from the browser clock, so a wrong phone clock corrupted the audit trail. | Trigger `blood_requests_stamp_times` sets them from the database clock and ignores client values. The front end no longer sends them. | DB checks "timestamps come from the database clock" and "client cannot forge stage timestamps" |
| S7 | Low (consent) | `profiles.availability` still defaulted to `Available`, and the unused `handle_new_user()` invented blood group `O+`. | The default is now `Unavailable`, and the function never invents a group. A live check found no trigger on `auth.users`, so no one had been listed without opting in. | DB checks "new profiles default to Unavailable" and "profile without availability is not listed" |
| S8 | Low | Identities without an email (phone or anonymous sign-in) could claim someone else's address in `profiles.email`. | Such profiles get `<id>@no-email.invalid`, an address only that user can hold. | DB check "identity without email cannot claim an address" |
| S9 | Hardening | The CSP allowed connections to **any** `*.supabase.co` project. | Pinned to `kkcwwbcmgvgmywsrvysj.supabase.co` (HTTPS and WSS). Documented in `docs/OPERATIONS.md`. | `vercel.json` validated |
| S10 | Low | Raw unique-constraint text, with internal index names, could reach the user. | `friendlyError` replaces it with "This was already submitted. Refresh to see it." | Unit test |

## Bugs fixed

| # | Problem | Fix |
| --- | --- | --- |
| B1 | **Stale data across accounts.** A slow load could write the previous user's requests and notifications after logout or a user switch. | Every loader drops its result if the signed-in user changed. Logout and user switches also reset the loading and error state. |
| B2 | **Logout did nothing when offline**, with no message, so a shared phone stayed signed in. | If the server can't be reached, the session is removed locally anyway. The Profile and Settings buttons are disabled while busy. |
| B3 | Request status went stale after a "Match confirmed" alert. Alerts sent while the phone slept never appeared. | An alert about a request reloads that request. After a Realtime reconnect, notifications and requests are fetched again. |
| B4 | **Deadlines followed the device time zone.** A relative abroad entering "6 PM" gave the hospital the wrong time. | Deadlines are entered and shown in IST (`+05:30`, `Asia/Kolkata`) on every device. Devices outside India see an "IST" label. The date picker's minimum is today's date in India. |
| B5 | The donor directory was **cut at 500 rows**, so counts and city searches silently went wrong as it grew. | The directory loads in pages of 1,000, in a stable order, up to 10,000. The list shows 60 donors at a time with "Show more". |
| B6 | "Not now" in the city dialog **erased the saved city**, and a lookup that finished afterwards could still save one. | "Not now" only closes the dialog and cancels the lookup. Only "Forget" clears the city. Checked in the browser. |
| B7 | A failed "mark as read" restored an old list, dropping alerts that arrived meanwhile. | Only the affected notifications are set back to unread. |
| B8 | Registration could be submitted twice after "check your email". | The submit button stays disabled after success. |
| B9 | Changing state on the Profile page silently picked the first district as the city. | The city is cleared, with a "Select city" prompt. "Other" keeps its text box open. |
| B10 | Signed-in users could open `/register`. | They're redirected to the Dashboard, as `/login` already does. |
| B11 | Donor detail said "Donor not found" when the directory had actually failed to load. | It now shows an error with Retry. |
| B12 | Registration and Profile offered different city lists, so a donor who registered with "Bengaluru" saw "Other" on their profile. | One location module (`src/lib/locationData.js`) with `statesFor` and `citiesFor`, used by both pages. |

## Performance

| Problem | Fix |
| --- | --- |
| The loading screen waited for the profile **and** three list queries, in sequence. | Only the profile is awaited; the lists load in the background, and pages show their own loading states. First content is 2–4× faster. |
| Unused files shipped with every deploy: a 2.6 MB intro video, two 316 KB PNGs, several SVGs and the Vite starter sprite. | Brand originals moved to `brand/`, outside `public/`. Starter and duplicate files deleted. `dist/` went from 4.3 MB to 1.0 MB. |
| `blood_requests` was read with `select('*')` and no limit. | Named columns only, newest 100. |
| Submitting a request refetched the entire donor directory. | It refreshes only the request list (`refreshRequests`). |
| The coordinator queue had no limit, and each Refresh replaced the whole page with "Loading". | Limited to 200. Refresh keeps the queue on screen and marks only its button busy. |

## Code quality and dead code removed

- **Starter leftovers:** `src/App.css` (779 unused lines) and `src/assets/` (Vite starter images).
- **Unused overlay:** `GlobalLoading` and its context value. No page could ever show it.
- **Unused context values:** `createProfile` and `locationPreference`.
- **Unused exports:** `canTransition` (the database enforces transitions; the test now covers `nextCoordinatorStatus`), `pilotConsentVersion`, the unused `road` field from reverse geocoding, and the unused phone branch of `validateEmergencyRequest`.
- **Dead legacy code:** the `required_date` fallback. A read-only live check confirmed the column doesn't exist.
- **Duplicates merged:**
  - `PROFILE_COLUMNS` was defined twice; it's now one constant.
  - The geolocation and reverse-geocoding flow was written three times; it's now one tested `locateCity()` helper.
  - `src/data/locationData.js` and `src/lib/locationData.js` are now one module.
- **Dependencies:** all used; none removed.

## Accessibility and UX

- **Page titles:** every page now has its own browser-tab title, e.g. "Find blood · B Connect" (WCAG 2.4.2). Before, every page had the same title.
- **Registration errors:** the field the error refers to is marked `aria-invalid`, outlined in red and focused. Typing in it clears the mark.
- **Theme colour:** the browser theme colour now matches the brand red (`#DF1827`).

## User feedback addressed

The feedback came from this project's own requests:
- Fewer navigation sections.
- A minimal home page.
- A mobile-friendly layout.
- Find blood and Donors merged.
- One filter row.
- A fixed time picker.
- Tamil and English quotes.
- A compact footer.
- A shorter account menu.
- Authorship in the code only.

All of these were checked again at 375 px. Every route had zero horizontal overflow, and every image and button had an accessible name. The author names appear in 10 source headers and in `package.json`, and in 0 built files.

## Tests performed

| Suite | Result |
| --- | --- |
| `npm run lint` | Clean |
| `npm run test:run` (9 files) | 70 / 70 pass. New tests cover: IST deadline handling (also through the request form), `locateCity`, the duplicate-error message, page titles, the Register redirect, field focus and `aria-invalid`, "Show more", and the transition map. |
| `npm run test:db` | 74 / 74 pass. All 6 migrations are applied, and migration 6 is applied twice to prove it is re-runnable. |
| `npm run verify:migrations` | 6 / 6 verified |
| `npm run build` | Pass |
| `npm audit` | 0 vulnerabilities |
| Browser regression (signed in, 375 px) | 20 routes checked for overflow, accessible names and titles. Splash timing measured. The reset page stays locked without a link. Find blood counts load. "Not now" keeps the saved city. |
| Lighthouse 12.6.1 mobile (production build) | Home, Login and Safety each score 96 / 100 / 100 / 100 |

## Remaining items and recommendations

1. **Migration 6 is live** (applied 2026-11-24 in one transaction and recorded in `supabase_migrations.schema_migrations`). Nine read-only checks confirmed the triggers, policy, grants and functions are in place.
   - The live smoke test, extended with five checks for this pass, gave **24/24 PASS** and left 0 test rows behind.
   - Security Advisor: 0 errors. Two of its warnings are the intended ones for the `create_pilot_request` and `coordinator_match_ready` RPCs.
   - The two "RLS enabled, no policy" notes (`donor_eligibility_reviews`, `match_approvals`) are deliberate: only the protected server workflow writes those tables, so browsers get no access.
   - The third warning is an Auth setting, **"Leaked password protection"** (checks new passwords against HaveIBeenPwned). Turn it on under Authentication → Providers → Email → Password security. It may need a paid plan; this project is on the Free plan.
2. **Turn on "Secure password change"** in Supabase Auth (see `docs/OPERATIONS.md`). The page fix stops the shortcut in the UI, but the API itself still allows a password change from any session.
3. **Directory scale.** Paging fixes the silent cut-off. Past a few thousand listed donors, move the filtering and counts to the database, with server-side city and blood-group queries.
4. **Context split (optional).** One context carries both auth and data, so each data refresh re-renders the shell. This is not measurable at the current size. Split it if the app grows.
5. From the first report, still open: deploy, and set the production Auth URLs; one real-inbox sign-up test; provision the first verified partner; initialise Git. The project still isn't under version control, so nothing here is committed.
