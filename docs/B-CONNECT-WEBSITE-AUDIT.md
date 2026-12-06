# B-Connect Website Audit

> **Historical.** All findings were fixed on 23 Nov 2026 (see docs/AUDIT-REMEDIATION-REPORT.md).

## The most important findings

The read-only review found **16 actionable issues**. The most urgent are: blood-request submissions send a `required_date` field that the maintained database migrations do not define or grant; registration defaults can submit an invalid blood group (`O++`); and donor distance filtering uses a distance value that the app does not load. A legacy SQL helper could also allow forged notifications **if it was applied**—the local source does not prove that the live database has this policy.

This review inspected the local source and configuration only. No application code or database settings were changed; no tests, builds, migrations, browser checks, exploit attempts, or live-service checks were run. Where findings depend on hosted configuration, they are marked as conditional or unverified.

## Findings

### 1. Emergency request submissions may fail because `required_date` is missing from the maintained schema — High

**Evidence:** [`RequestBloodPage.jsx`](../src/pages/RequestBloodPage.jsx#L260-L279) sends `required_date`, and [`pilotApi.js`](../src/lib/pilotApi.js#L12-L17) passes it to the `blood_requests` insert. The maintained baseline migration defines the table without that column ([`20260814163946_bconnect_security_baseline.sql`](../supabase/migrations/20260814163946_bconnect_security_baseline.sql#L35-L53)); the coordination migration's insert grant also omits it ([`20260814172516_pilot_coordination.sql`](../supabase/migrations/20260814172516_pilot_coordination.sql#L149-L151)). The only column-adding script is a root-level helper, while the README says root SQL setup files are deprecated ([`README.md`](../README.md#L12-L14)).

**Why it matters:** A database created from the maintained migrations can reject an emergency request. Even if someone added the column separately, the authenticated insert may lack permission for it.

**Recommended fix:** Add the field, type, constraints, and appropriate grant in a versioned migration—or remove it from the payload in favor of a canonical existing field. Add a migration-backed request-submission smoke test.

### 2. New registrations default to an invalid blood-group value — High

**Evidence:** [`RegisterPage.jsx`](../src/pages/RegisterPage.jsx#L11-L15) initializes `bloodGroup` to `O+` and `rhFactor` to `+`. The blood-group dropdown offers `A`, `B`, `AB`, and `O` ([lines 278–279](../src/pages/RegisterPage.jsx#L278-L279)), and registration concatenates the two values ([lines 120–121](../src/pages/RegisterPage.jsx#L120-L121)). The untouched defaults therefore produce `O++`, and the dropdown has no matching initial option.

**Why it matters:** A profile can store a blood group the app does not support, undermining donor matching and displaying incorrect health information.

**Recommended fix:** Pick one representation (full groups, or ABO plus Rh), initialize the form consistently, validate the final value against the eight supported groups, and test the default registration payload.

### 3. Distance filter and displayed distance use a value the app never loads — High

**Evidence:** [`App.jsx`](../src/App.jsx#L75-L91) loads donor directory fields without `distance_km`, latitude, or longitude. [`FindBloodPage.jsx`](../src/pages/FindBloodPage.jsx#L15-L18) filters using `Number(donor.distance_km)`, and [line 146](../src/pages/FindBloodPage.jsx#L146) displays the value.

**Why it matters:** Missing distances become `NaN`, so a distance limit does not exclude donors, and the UI can show “Approx. undefined km away.” This is particularly misleading in an emergency search.

**Recommended fix:** Supply a trustworthy computed distance before showing the feature, or remove the distance filter and distance claim until distance data exists. Handle unknown distances explicitly.

### 4. A legacy notification policy could permit forged alerts if deployed — High, conditional

**Evidence:** [`add_notification_policy.sql`](../add_notification_policy.sql#L1-L5) allows an INSERT when the caller is authenticated but does not bind `user_id` to the caller or an authorized workflow. The maintained baseline instead grants no authenticated notification inserts ([migration lines 206–227](../supabase/migrations/20260814163946_bconnect_security_baseline.sql#L206-L227)) and uses self-read RLS ([line 260](../supabase/migrations/20260814163946_bconnect_security_baseline.sql#L260-L261)).

**Why it matters:** **If the helper was applied**, any signed-in user could potentially create a notification for another user. The repository does not establish whether the hosted database has this policy.

**Recommended fix:** Quarantine the helper and verify deployed policies before launch. Keep browser notification inserts disabled; create alerts through a narrowly authorized server-side workflow. Do not treat this as a confirmed production vulnerability until the live policy state is checked.

### 5. Request consent and request creation are not atomic — Medium

**Evidence:** [`pilotApi.js`](../src/lib/pilotApi.js#L4-L17) inserts a consent row first, then inserts the blood request. There is no transaction, rollback, or idempotency mechanism in this client flow.

**Why it matters:** If the request insert fails, the consent row remains on its own. A retry can create duplicate or ambiguous consent records.

**Recommended fix:** Create both records in one authorized database transaction/RPC, with a retry-safe idempotency key and a test for failure on the second insert.

### 6. Key request/application fields lack server-side validation and abuse controls — Medium

**Evidence:** The client validator is in [`validation.js`](../src/lib/validation.js#L3-L18). The maintained request schema constrains units and emergency level but the reviewed schema did not define comparable bounds/format checks for several free-text fields ([baseline migration lines 35–53](../supabase/migrations/20260814163946_bconnect_security_baseline.sql#L35-L53)). Partner-application text is trimmed client-side but otherwise passed by the page ([`PartnerApplicationPage.jsx`](../src/pages/PartnerApplicationPage.jsx#L14-L21)). No corresponding rate-limit or duplicate-suppression control was found in the reviewed source.

**Why it matters:** Direct API callers can bypass browser validation and submit oversized or invalid content. This is an integrity and abuse-resistance gap, not evidence of cross-user data access.

**Recommended fix:** Enforce length limits, enumerations, nonblank/format rules, and valid timestamps in database constraints or a validated RPC. Add rate limits, duplicate suppression, and quotas appropriate to the service.

### 7. “Available Later” can never match the loaded donor data — Medium

**Evidence:** [`App.jsx`](../src/App.jsx#L75-L79) loads only donors whose availability is `Available`, while [`FindBloodPage.jsx`](../src/pages/FindBloodPage.jsx#L107-L110) offers `Available Later` and filters for that value ([lines 15–18](../src/pages/FindBloodPage.jsx#L15-L18)).

**Why it matters:** Selecting the advertised option always produces an empty result from the current app state.

**Recommended fix:** Load all intended availability states and filter them consistently, or remove the unavailable option and explain the directory's scope.

### 8. Users cannot mark notifications as read — Medium

**Evidence:** [`NotificationsPage.jsx`](../src/pages/NotificationsPage.jsx#L4-L35) renders notifications without a read action or database update. [`App.jsx`](../src/App.jsx#L10) counts unread records, and [lines 110–117](../src/App.jsx#L110-L117) load them without changing their status.

**Why it matters:** Alerts and the unread count can remain indefinitely, and users cannot reach a genuine “all caught up” state.

**Recommended fix:** Add per-notification and/or mark-all-read actions, persist them for the signed-in user, and provide loading/error feedback.

### 9. Profile edits can appear saved without being durable — Medium

**Evidence:** [`ProfilePage.jsx`](../src/pages/ProfilePage.jsx#L75-L108) updates React state before the database write, and its failure message says the changes are saved locally even though this handler writes no durable local cache. The editable `additional_info`/bio field is included in local state ([lines 79–86](../src/pages/ProfilePage.jsx#L79-L86)) but omitted from the Supabase update ([lines 94–102](../src/pages/ProfilePage.jsx#L94-L102)); the profile is later loaded from the database in [`App.jsx`](../src/App.jsx#L238-L241).

**Why it matters:** Changes can disappear after refresh or sign-in, while the interface suggests they were saved.

**Recommended fix:** Persist first and update context from the returned row; keep the form open for retry on failure; only claim a local save if a real persistent cache exists. Confirm the database column and permissions before saving `additional_info`.

### 10. Data-loading failures can look like a valid empty directory — Medium

**Evidence:** [`App.jsx`](../src/App.jsx#L72-L124) catches donor, request, and notification loading failures and only logs a warning. The notification query does not surface its error. Pages such as [`RequestsPage.jsx`](../src/pages/RequestsPage.jsx#L20-L29) render empty-state text from the resulting arrays.

**Why it matters:** A network, schema, or permission failure may look like “no donors” or “no active requests,” so users can make decisions from incomplete data.

**Recommended fix:** Track loading/error state per resource, check each query error, show a retryable error instead of empty-state text, and add redacted operational logging.

### 11. Coordinator match action can be offered before protected prerequisites exist — Medium

**Evidence:** [`CoordinatorPage.jsx`](../src/pages/CoordinatorPage.jsx#L46-L55) offers the `REVIEWED` to `MATCHED` action after checking only for an assigned donor. The database transition trigger also requires an approved match-approval row and an approved donor-eligibility review ([`20260814172516_pilot_coordination.sql`](../supabase/migrations/20260814172516_pilot_coordination.sql#L182-L194)). The page does not provide the protected approval workflow.

**Why it matters:** A coordinator can be presented with an action that fails because its prerequisites cannot be satisfied from that screen.

**Recommended fix:** Gate the action on verified prerequisites or show the required external step and a specific failure message; do not weaken the database checks to make the button work.

### 12. CI uses Node 20 while the locked Supabase package declares Node 22+ — Medium

**Evidence:** [`.github/workflows/ci.yml`](../.github/workflows/ci.yml#L18-L21) configures Node 20. The lockfile resolves `@supabase/supabase-js` 2.111.0 with a Node `>=22.0.0` engine declaration, while [`package.json`](../package.json#L17-L17) allows a caret range.

**Why it matters:** CI and Node 20 local installs are outside the locked package's declared engine range; a future install or enforcement change may fail or behave inconsistently.

**Recommended fix:** Align CI and supported local/runtime Node versions with the locked dependency, declare the engine and package-manager policy, and update dependencies through controlled CI checks.

### 13. Profile email is not bound to the authenticated identity during provisioning — Low

**Evidence:** The baseline allows profile INSERT to include `email` ([migration lines 212–213](../supabase/migrations/20260814163946_bconnect_security_baseline.sql#L212-L213)); the self-insert policy checks the profile ID but not email ([lines 231–232](../supabase/migrations/20260814163946_bconnect_security_baseline.sql#L231-L232)). The client submits `user.email` in [`App.jsx`](../src/App.jsx#L252-L263). The migration defines `handle_new_user()` ([lines 267–289](../supabase/migrations/20260814163946_bconnect_security_baseline.sql#L267-L289)), but no trigger installation was found in the reviewed migrations.

**Why it matters:** A direct API caller may create their own profile with an email value that differs from the authenticated account. This is a data-integrity concern; the review did not find that it grants access to another account.

**Recommended fix:** Provision profile email server-side from the authenticated identity or install a carefully scoped auth trigger; do not trust a client-supplied email as the identity source.

### 14. Request-form status messages are not announced to screen readers — Low

**Evidence:** [`RequestBloodPage.jsx`](../src/pages/RequestBloodPage.jsx#L433-L440) renders validation/submission feedback in a plain `div` without a live-region role or association with the form fields.

**Why it matters:** Users relying on assistive technology may not hear whether submission failed or succeeded.

**Recommended fix:** Use appropriate `role="alert"` for errors and `role="status"`/`aria-live="polite"` for progress and success; associate field errors with their inputs.

### 15. Automated tests do not cover critical user and security paths — Low

**Evidence:** The reviewed tests are limited to [`pilotWorkflow.test.js`](../src/lib/pilotWorkflow.test.js) and [`validation.test.js`](../src/lib/validation.test.js). CI runs lint, Vitest, migration text checks, and build ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml#L21-L25)), but the reviewed project has no tests for request API/persistence, registration, donor filters, coordinator approvals, RLS, or browser flows.

**Why it matters:** Critical failures such as schema drift and lost edits can remain undetected while CI passes.

**Recommended fix:** Add API and component tests for the findings above, integration tests for auth/request/profile/coordinator flows, migration-built RLS tests, and meaningful coverage thresholds. Make migration checks validate structure or behavior rather than only text tokens.

### 16. Realtime notification failures are invisible and alert timers are not cleaned up — Low

**Evidence:** [`App.jsx`](../src/App.jsx#L177-L214) subscribes to a Supabase channel without a status/error callback. Notification handlers create timeouts ([lines 197–199](../src/App.jsx#L197-L199)) that are not cancelled in the cleanup at [lines 212–214](../src/App.jsx#L212-L214).

**Why it matters:** A failed realtime subscription is not surfaced, and an older timer can clear a newer alert after rapid events or a session change.

**Recommended fix:** Handle subscription status/errors, provide a refresh/retry fallback, and cancel or replace alert timers during cleanup.

## A sensible order for strengthening the site

1. **Check the deployed state first:** verify current Supabase migrations and notification policies. Do not apply root-level legacy SQL helpers blindly.
2. **Restore core correctness:** resolve the `required_date` contract, validate registration blood groups, and either provide real donor distances or remove distance claims.
3. **Protect integrity and privacy:** enforce database-side validation and abuse limits; make request/consent writes atomic; bind profile identity fields to the authenticated account.
4. **Fix user-facing workflow gaps:** profile persistence, donor availability options, notification read actions, coordinator prerequisites, and clear retryable data errors.
5. **Raise release confidence:** align Node versions; add accessibility feedback, realtime cleanup, and component/integration/RLS tests.

## What is not established by this source review

The live Supabase schema, RLS policies, grants, auth trigger settings, Realtime state, rate limits, retention practices, hosted Vercel headers, and external coordinator workflows were not checked. The notification-policy risk is conditional on the legacy SQL having been applied. No dependency-advisory or license scan was run. The project folder did not expose a usable Git working tree, so its commit history and tracked-file state were not verified.

## Positive foundations

The maintained Supabase baseline appears to scope user-facing records by participant, and its donor projection excludes direct contact details, birth dates, home addresses, and free-text health notes. No service-role key or confirmed cross-user RLS bypass was found in the reviewed files. The project has maintained migrations, CI configuration, Vercel routing/security configuration, and initial tests for pure validation/workflow helpers.
