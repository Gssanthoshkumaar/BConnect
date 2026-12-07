# B Connect — Project Report

**Version:** 0.1.0 (pilot) · **Report date:** 2026-12-06 · **Live site:** https://b-connects.vercel.app
**Live database:** Supabase project `kkcwwbcmgvgmywsrvysj` (PostgreSQL 17.12)

---

## 1. Overview and objectives

B Connect is a web application that helps people in India find blood donors
quickly and safely. Since 25 Nov 2026 it works **person to person** (the
owner's decision, replacing the earlier hospital-approval model): a member
finds compatible donors and asks one directly; the donor accepts or declines;
only after acceptance do the two people see each other's name, phone and email
(address only if its owner allows it) and chat to arrange the donation at a
licensed blood bank or hospital. Donor phone numbers are never published in
lists. A signed-in member must have a complete donor profile (blood group,
phone, date of birth, city) before using any donor feature, whether they
signed up by email or with Google. A small assistant, **B Connect Assist**,
guides people around the site and answers typed questions with Google Gemini
through a server function (signed-in members, limited per day).

Objectives:

1. **Speed** — a family can see compatible donors and send a request in
   minutes, from any phone, on slow networks.
2. **Safety** — correct blood-group compatibility; eligibility is checked by
   the blood bank or hospital on the day, never by the app; limits, blocking
   and reporting curb misuse; paying for blood is banned.
3. **Privacy** — donors opt in, appear by name, blood group and city, and keep their
   contact details hidden until they accept a request; everyone can download or
   erase their own data (DPDP Act 2023).
4. **Accessibility** — usable by everyone in India: mobile-first, simple
   language, English and Tamil interface, screen-reader and keyboard friendly.
5. **Trust** — every privileged rule is enforced in the database and tested
   as real users; accounts with two-step verification are protected even if
   their password leaks.

B Connect is **not an emergency service**; the app points to 112/108 throughout.

## 2. Technology stack

| Layer | Technology | Version |
| --- | --- | --- |
| UI library | React | 19.3 |
| Routing | React Router (lazy routes) | 7.18 |
| Build tool | Vite | 6.4 |
| Styling | Tailwind CSS (custom design tokens) | 3.4 |
| Icons | lucide-react | 1.78 |
| Fonts | Inter Variable, Source Serif 4 Variable (self-hosted, Fontsource); system Tamil fonts | 5.x |
| Translations | Built-in layer (`src/lib/i18n.js`), no dependency | — |
| Backend-as-a-service | Supabase: Postgres, Auth (password, TOTP MFA, CAPTCHA), PostgREST, Realtime | supabase-js 2.119 |
| Database | PostgreSQL | 17.12 |
| Bot check (optional) | Cloudflare Turnstile | — |
| Unit/component tests | Vitest, Testing Library, jsdom | Vitest 4.1 |
| Accessibility tests | axe-core | 4.14 |
| Database tests | PGlite (in-memory Postgres 17) | 0.5.17 |
| Browser tests | Playwright | 1.65 |
| Linting | ESLint (react-hooks, react-refresh) | 9.39 |
| CI | GitHub Actions | Node 22 |
| Server functions | Vercel Node functions (`api/`, code in `server/`): Gemini REST API, Twilio REST API | Node 22 |
| Hosting target | Vercel (static SPA, two functions, headers) | — |

Runtime: Node.js ≥ 22 for development and CI. The shipped site is static
files plus two small serverless functions (no extra npm packages: they use
`fetch`). Runtime dependencies: 7 (React, React DOM, React Router, supabase-js,
lucide-react, two font packages); `npm audit`: 0 vulnerabilities.

## 3. System architecture

```
Browser (React SPA)
  ├─ LanguageProvider (English / தமிழ், saved on the device)
  ├─ AuthContext ← useAppData(): session, profile, requests, donors,
  │                notifications, Realtime, two-step gate
  ├─ ErrorBoundary (crash screen, resets on navigation)
  ├─ Pages (lazy) ── PageShell (header, nav, emergency strip, footer, bottom bar)
  ├─ supabase-js ──► Supabase Auth   (password, reset, TOTP two-step, OAuth, CAPTCHA)
  │              ──► PostgREST       (tables under RLS; request, contact, chat,
  │                                   block, report, export and delete RPCs)
  │              ──► Realtime        (notifications INSERT for the signed-in user)
  ├─ B Connect Assist (launcher; panel loaded on first open)
  │     buttons answered in the browser ─► supabase-js (requests, status)
  │     typed questions ─► POST /api/chatbot ─► Supabase (session check,
  │                         consume_ai_quota) ─► Google Gemini
  │     request (confirmed) ─► send_donation_request ×≤5 ─► POST
  │                         /api/emergency-notify ─► Supabase (session,
  │                         request, claim_emergency_alert) ─► Twilio SMS
  ├─ Turnstile ───► challenges.cloudflare.com (only when a site key is set)
  └─ fetch ──────► OpenStreetMap Nominatim (reverse geocode city, optional)
Supabase Postgres
  ├─ 18 tables, RLS on all, column-level grants, 40 policies
  │  (24 access rules + 15 restrictive two-step rules + 1 complete-profile rule)
  ├─ 36 functions (14 RPCs, 6 access/notify helpers, 3 encryption helpers,
  │  13 trigger/helper functions)
  ├─ 11 triggers (directory sync, email binding, verification reset, adult
  │  date of birth, phone and address encryption, transition guard, rate
  │  limit, timestamps, audit log, application cap)
  └─ phone and address stored encrypted (pgcrypto AES-256, key in Supabase
     Vault; migration 15, applied 7 Dec 2026)
Hospital tables from the earlier model (partners, coordinators, eligibility,
matches, blood_requests) remain in the database, unused by the app.
```

### Folder structure

```
.
├─ src/
│  ├─ main.jsx, App.jsx, index.css
│  ├─ pages/          16 route components (Home, FindBlood, RequestBlood, Dashboard, CompleteProfile, …)
│  ├─ components/     PageShell, AuthCard, AppRoutes, ErrorBoundary, LanguageSwitch,
│  │                  BrandLogo, Preloader, SplashScreen, ChatBot (launcher),
│  │                  TwoStepPrompt/Settings, YourDataSettings, CaptchaField, …
│  │  └─ chat/        B Connect Assist panel and cards (request check, how-to
│  │                  guide, safety note, blood banks, my requests), on first open
│  ├─ lib/            supabaseClient, useAppData, useLocationSetting, i18n, mfa,
│  │                  captcha, accountApi, p2pApi, authReturn, profileCompletion,
│  │                  safeRedirect, utils, validation, chatbotApi, chatIntents,
│  │                  useChatHistory, alertText, …
│  ├─ data/           hospitals, blood banks, quotes, assistant content and
│  │                  suggestion ids, i18n/ta (Tamil dictionary)
│  ├─ assets/auth/    sign-in artwork (AVIF/WebP, 1x/2x; login, register, recovery)
│  └─ test/           page, form, account, two-step, Tamil and accessibility tests
├─ api/               chatbot.js, emergency-notify.js (Vercel functions, thin)
├─ server/            chatbotService, emergencyNotify, supabaseAuth, twilio
├─ e2e/               Playwright browser tests + fakeSupabase.js
├─ supabase/
│  ├─ migrations/     14 versioned migrations (source of truth)
│  ├─ supabase_all_in_one.sql   the final schema in one re-runnable script
│  └─ legacy-sql/     superseded hand-run helpers (do not run)
├─ scripts/           test-db.mjs, test-all-in-one.mjs, verify-migrations.mjs,
│                     verify-vercel.mjs, check-translations.mjs,
│                     live-smoke-test.sql, generate_auth_art.py, make_logo.py
├─ public/            logo sizes (bc-mark-*.webp/png), favicon, apple-touch icon, robots.txt
├─ brand/             original logo art (BC-Newlogo.png) and intro video (not shipped)
├─ docs/              deployment, operations, audits, plans, prompts
├─ config/            deployCheck.mjs (Vercel build guard, shared with checks)
├─ .github/workflows/ci.yml   quality job + browser-test job
├─ vercel.json, .vercelignore, playwright.config.js, vite.config.js
└─ CLAUDE.md, AGENT.md, PROJECT_REPORT.md, README.md
```

About 9,400 lines of application code (JS/JSX, excluding tests and the
Tamil dictionary), about 600 lines of server code, and an 803-entry Tamil
dictionary.

## 4. Front end

- **App shell** — `App.jsx` composes providers only: `LanguageProvider`,
  `AuthContext` (fed by `useAppData`), an `ErrorBoundary` that shows a
  recovery screen instead of a blank page, and the routes. `useAppData`
  restores the session, loads the profile (awaited) and three lists in the
  background (`dataStatus` per list), subscribes to Realtime, and ignores
  results for a user who has signed out. If the account has an authenticator
  app and the session has not entered its code, nothing loads: the
  "Enter Your Code" screen is shown instead of every page.
- **Start-up** — a small animated loader (five coloured bars, no background)
  floats over the page while the session is read from the device. The page
  frame appears as soon as that is done; the profile is awaited for at most
  3 seconds (`STARTUP_WAIT_MS`), so a slow Supabase never keeps people on a
  blank screen. Pages render only after start-up settles, so early clicks
  are not lost.
- **Navigation** — laptops: header (logo, tagline, city, language, Request
  blood, alerts bell, account menu), grey nav row, emergency strip, footer.
  Phones: a 56px header, a one-line emergency strip with just 112 and 108,
  an icon-only bottom bar with a raised Request button, and a footer with the
  links in a two-column grid. Every page sets its own tab title.
- **Pages** — Home (blood-group search), Find blood (compatibility counts,
  city filter, a Request button on every donor), Request blood (pick up to 3
  compatible donors), Dashboard (requests sent and received), Notifications
  (one row per person, filter chips: All, Requests, Accepted, Declined,
  Messages, General), Conversation `/messages/:personId` (request cards,
  Accept/Decline, contact card, live chat, block and report), Profile,
  Settings (alerts, city, language, contact sharing, blocked people,
  two-step verification, your data, help & safety), Legal pages,
  Login/Register/Forgot/Reset (shared card), Complete your profile
  (`/complete-profile`, the same card), 404. Old hospital addresses
  (`/coordinator`, `/partner-apply`, `/request/:id`) redirect to the dashboard.
- **Complete your profile** — a Google account arrives with only a name and
  an email. `ProtectedRoute` (and the home page) send any signed-in account
  missing blood group, phone, date of birth or city to `/complete-profile`,
  which asks for those plus country/state, the optional "list me" box and the
  terms box, with the same rules as email sign-up (18+), then returns to the
  page the person wanted. Privacy, Terms, Safety and Settings stay open.
- **B Connect Assist** — a round button at the bottom right (above the bottom
  bar on phones). It is hidden while a two-step code is needed, and on
  phones on the Request blood and conversation pages, where it would cover
  the form. `ChatBot.jsx` is only the launcher; the panel and its cards
  download on first open. The welcome screen offers up to four actions
  that suit the page and the person (sign in, finish profile, eligibility,
  request blood, my requests, blood banks, "how do I…" guides). It talks in
  short messages and acts like an agent, all in the browser at no cost:
  danger words ("chest pain", "not breathing") get a call-108/112 note first;
  plain requests are carried out ("find O+ donors in Trichy" opens Find blood
  with both filters, "open settings", "reply in Tamil"); "Can I donate?" asks
  one question at a time (last donation, then sex only if it matters, age,
  weight, recent health) with tap-to-answer replies and stops as soon as the
  answer is clear; "I need blood" asks only what is missing and shows one card
  to check before anything is sent to the 5 best-matching donors not already
  asked (`chatAgent.js`, `chatFlows.js`). "How do I…" answers are a small card
  of steps with a button to the page. Anything else goes to `/api/chatbot`
  with the language, the page name and at most the last 4 turns; the reply is
  1–3 short sentences, up to 2 suggestion ids, a `safety` level and an
  optional `action` (shown as a button, run only when tapped). Any illness,
  medicine or pregnancy question always shows the "talk to a doctor" note.
  Chat history is kept per account on the device (40 messages) and deleted at
  sign-out. English and Tamil.
- **Sign-in errors** — when Supabase returns from Google or an email link
  with `?error=…`, `authReturn.js` takes it out of the address bar and the
  login page says "Sign-in did not finish…" (or that the link expired).
- **Request dialog** — accessible modal (bottom sheet on phones): blood group,
  units, city and hospital/blood bank, IST date and time, optional message,
  safety note; sends to each chosen donor with its own idempotency key and
  reports per donor.
- **Sign-in card** — pointillist artwork (three paintings: login, register,
  recovery; AVIF/WebP at 1x and 2x, never downloaded on phones) beside the
  form, on a soft neutral blended background. Fits 360×640 to 1920×1080
  without scrolling.
- **Languages** — `t()` from `useT()` wraps every visible string; English text
  is the key, Tamil lives in `src/data/i18n/ta/` (common, auth, browse,
  account, requests, chat, assistant) and is downloaded only when chosen
  (about 27 KB gzipped).
  `npm run check:i18n` fails on missing or unused entries. By the owner's
  choice, the sign-in pages (`<EnglishOnly>`), the header tagline and city
  picker, the home badge and the footer stay in English. Tamil text is kept
  short (one line for buttons); a native-speaker review is pending.
- **Logo** — the "BC" blood-drop-in-hand mark from `brand/BC-Newlogo.png`,
  shipped as 48/96/192 px WebP (header), a 192 px PNG (alert icon), a 32 px
  favicon and a 180 px home-screen icon, all made by `scripts/make_logo.py`.
- **Design system** — Tailwind tokens: brand red (`#DF1827`), neutral greys,
  paper/field colours for the sign-in card, Inter and Source Serif 4,
  `short`/`tiny` screens for short laptop and phone windows; Tamil gets taller
  lines and wrapping headings through `:lang(ta)` rules.
- **Performance** — route-level code splitting and vendor chunks. Main
  bundle 61.1 KB (19.9 KB gzipped); React 69 KB, Supabase 60 KB, Router 14 KB
  gzipped (cached separately); CSS 10.2 KB gzipped; the assistant panel
  41 KB (13.9 KB gzipped) only when opened.

## 5. Back end and database (Supabase)

### Tables

| Table | Purpose | Browser access |
| --- | --- | --- |
| `profiles` | Each user's private profile (name, phone, blood group, DOB, city, availability); phone and address stored encrypted | Own row only; insert/update of safe columns; phone and address write-only |
| `donor_directory` | Projection of opted-in donors: name, blood group, city (no contact data) | Available donors + own entry, complete profiles only; 8 safe columns |
| `blood_requests` *(legacy, unused)* | Emergency requests with status workflow | Requester + two-step-verified partner coordinators read; coordinators update workflow columns |
| `notifications` | In-app alerts | Own alerts; may mark read |
| `donation_history` | Donation records | Own records, read-only |
| `donation_requests` | Person-to-person requests (requester, donor, need, status; `alerted_at` = when an SMS went out) | The two people, read-only; changed only by RPCs |
| `donation_messages` | Chat for accepted requests | The two people, read-only; written by `send_donation_message` |
| `user_blocks` | Who blocked whom | Own blocks, read-only; written by `set_user_block` |
| `abuse_reports` | Reports of misuse | Own reports, read-only; written by `report_user` |
| `ai_usage` | AI questions per member per India day | None; only `consume_ai_quota` reads or writes it |
| `pilot_organizations` *(legacy, unused)* | Partner hospitals / blood banks | Verified partners, read-only |
| `organization_applications` *(legacy, unused)* | Applications to become a partner | Own applications; insert form fields only |
| `coordinator_memberships` *(legacy, unused)* | Which users coordinate which partner | Own memberships, read-only |
| `request_consents` *(legacy, unused)* | Consent captured with each request | Own consents, read-only |
| `donor_eligibility_reviews` *(legacy, unused)* | Partner eligibility decisions | None (server only) |
| `match_approvals` *(legacy, unused)* | Approved donor ↔ request matches | None (server only) |
| `contact_releases` *(legacy, unused)* | Phone numbers released after a match | The two parties, until expiry |
| `request_audit_log` *(legacy, unused)* | Append-only history of request changes | Requester and partner coordinators |

Every user-data table also has a restrictive `<table>_require_mfa` policy: an
account with a verified authenticator app gets no rows from a password-only
session. `donor_directory` has one more restrictive policy,
`donor_directory_require_complete_profile`: an incomplete profile sees no donors.

### Functions and triggers

| Function | Kind | Role |
| --- | --- | --- |
| `create_pilot_request(...)` | RPC (legacy, unused) | Two-step check, validates every field, 5/hour limit, 10-minute duplicate check, idempotency key, writes consent + request atomically |
| `coordinator_match_ready(uuid)` | RPC (legacy, unused) | Tells a coordinator whether protected approvals exist |
| `export_my_data()` | RPC (authenticated) | Everything held about the user as JSON (never the other party's phone) |
| `delete_my_account()` | RPC (authenticated) | Erases the user; refuses while any request (direct or legacy) is open or a match is in progress, the user is an active coordinator, or a partner has reviewed one of their requests (that history is kept) |
| `send_donation_request(...)` | RPC (authenticated) | Listed donor only, no self, no duplicate open request, ≤30 waiting and ≤50 per 24 h (advisory lock; migration 16), idempotency key; alerts the donor |
| `respond_to_donation_request(uuid, bool)` | RPC (authenticated) | Donor only, once; alerts the requester |
| `cancel_donation_request(uuid)` | RPC (authenticated) | Either person closes an open request |
| `get_donation_contacts(uuid)` | RPC (authenticated) | The other person's name, phone, email, city, address (if shared) — accepted requests only; phone and address decrypted here |
| `get_my_contact_details()` | RPC (authenticated) | The caller's own phone and address, decrypted (two-step checked); the browser cannot read those columns |
| `send_donation_message(uuid, text)` | RPC (authenticated) | Accepted requests only, ≤1000 characters, ≤20 per minute; alerts the other person |
| `set_user_block(uuid, bool)` / `report_user(uuid, uuid, text)` | RPC (authenticated) | Block (closes open requests) / report misuse |
| `consume_ai_quota(int)` | RPC (authenticated, called by `/api/chatbot`) | Sign-in + two-step check; adds one to today's count (India date) and returns false once the daily limit is reached |
| `claim_emergency_alert(uuid)` | RPC (authenticated, called by `/api/emergency-notify`) | True only for the caller's own `PENDING` request under 15 minutes old, with no SMS from that member in the last hour; stamps `alerted_at` |
| `p2p_caller()`, `p2p_is_blocked()`, `p2p_notify()` | Helpers (not callable) | Sign-in + two-step + complete-profile check, block check, typed alerts |
| `profile_is_complete()` | Access helper | True once the caller's profile has a valid blood group, phone, date of birth and city |
| `directory_display_name(text, uuid)` | Helper (not callable by anon) | The directory label: the name with whitespace normalised, or "Donor 1a2b3c4d" |
| `is_active_coordinator(uuid)` | Access helper (legacy) | Active membership **and** a two-step (`aal2`) session |
| `session_meets_mfa()` | Access helper | False for a password-only session of an account with two-step |
| `is_valid_blood_group(text)` | Helper | The eight ABO/Rh groups |
| `contact_key()`, `contact_encrypt(text)`, `contact_decrypt(bytea)` | Helpers (not callable) | Read the Vault key; AES-256 encrypt / decrypt a phone or address |
| `encrypt_profile_contact` | Trigger (×2) | Encrypts `phone_number` / `address_line1` into `phone_enc` / `address_enc`, empties the plain columns, removes the phone from sign-up metadata |
| `sync_donor_directory_from_profile` | Trigger | Keeps the directory in sync; label = the person's name, whitespace normalised (`directory_display_name`) |
| `bind_profile_email_to_identity` | Trigger | Profile email always comes from `auth.users` |
| `reset_verification_on_identity_change` | Trigger | Self-edited blood group/DOB loses partner verification |
| `enforce_blood_request_transition` | Trigger | Status workflow; only two-step coordinators; MATCHED needs eligibility + approval |
| `enforce_request_rate_limit` | Trigger | Rate limit re-checked under an advisory lock |
| `stamp_blood_request_times` | Trigger | Stage timestamps from the database clock |
| `audit_blood_request_change` | Trigger | Writes `request_audit_log` |
| `limit_pending_organization_applications` | Trigger | Max 3 pending applications, race-safe |
| `enforce_adult_date_of_birth` | Trigger | Date of birth must give an age of 18–100 (India date); empty allowed (error 23514) |
| `handle_new_user` | Optional hook | Not attached; never invents a blood group |

Request status workflow: `DRAFT → REVIEWED → MATCHED → CONFIRMED → FULFILLED`,
with `CANCELLED` possible from any non-final state (legacy `OPEN` → `REVIEWED`).

### Configuration

- Schema source: `supabase/migrations/` (16 files), all applied live and recorded
  in `supabase_migrations.schema_migrations` (16 on 7 Dec 2026: 30 waiting
  and 50 a day; 15 on 7 Dec 2026: encrypted phone and address; 14 on 6 Dec 2026: AI quota, SMS
  claim, adults only; 7–13 on 25–26 Nov 2026;
  9 fixes security-review findings: blocks cannot be detected, reports name
  only your own requests, contacts and chat close 7 days after the need;
  10 shows directory names as first name + last initial; 11 treats tabs and
  Unicode spaces as spaces; 12 shows the full name, as the owner asked;
  13 makes the database refuse the directory and p2p actions until a profile
  has blood group, phone, date of birth and city).
  Single-file equivalent: `supabase/supabase_all_in_one.sql`.
- Realtime publication `supabase_realtime` includes `public.notifications`.
- Auth: email/password and Google enabled (OAuth client "B Connect web");
  TOTP two-step available; CAPTCHA off until Turnstile keys are added; Site
  URL `https://b-connects.vercel.app`, redirects for it and localhost.
- Data: all test accounts and rows deleted on 26 Nov 2026 in one transaction
  (4 accounts, 4 profiles, 3 listings, 2 requests, 11 messages, 15 alerts);
  schema, policies, functions and migration history kept. An agent test
  account ("Claude", created by the owner on 6 Dec 2026) is set to
  Unavailable so it never appears in Find blood.

## 6. API endpoints and integrations

| Integration | Endpoint / object | Used by |
| --- | --- | --- |
| Supabase Auth | `signUp`, `signInWithPassword`, `signInWithOAuth('google')`, `resetPasswordForEmail`, `updateUser`, `signOut` (CAPTCHA token added when enabled) | Register, Login, Forgot/Reset, account menu |
| Supabase Auth MFA | `mfa.enroll`, `mfa.challengeAndVerify`, `mfa.listFactors`, `mfa.unenroll`, `mfa.getAuthenticatorAssuranceLevel` | Two-step setup and the code screen |
| Supabase Auth settings | `GET /auth/v1/settings` (anon key) | Google button: is the provider on? |
| PostgREST tables | `profiles`, `donor_directory`, `donation_requests`, `donation_messages`, `notifications`, `user_blocks` | Pages via supabase-js |
| PostgREST RPC | `send_donation_request`, `respond_to_donation_request`, `cancel_donation_request`, `get_donation_contacts`, `send_donation_message`, `set_user_block`, `report_user`, `export_my_data`, `delete_my_account` | Request dialog, conversation, settings |
| Supabase Realtime | channel `user-notifications-<uid>`, `INSERT` on `notifications` filtered by `user_id` | Live alerts, badge, chat refresh |
| Cloudflare Turnstile | `challenges.cloudflare.com/turnstile/v0/api.js` (explicit render, interaction-only) | Log-in, sign-up, forgot password (only with a site key) |
| OpenStreetMap Nominatim | `GET /reverse?format=json&lat&lon&zoom=12` | Optional "use my city" (only the city name is kept, on the device) |
| `POST /api/chatbot` | Body `{ message ≤800, language, page, history ≤4 turns / 2,000 chars }`, `Authorization: Bearer <session>`; returns `{ answer, suggestions[≤2] }` | B Connect Assist, typed questions |
| `POST /api/emergency-notify` | Body `{ bloodGroup, city, hospitalName, units }`, `Authorization: Bearer <session>`; returns `{ ok, sms: { sent, reason? } }` | B Connect Assist, after an emergency request |
| Google Gemini | `POST …/v1beta/models/<GEMINI_MODEL>:generateContent` (`x-goog-api-key`, JSON schema answer, 300 output tokens, 10 s timeout) | `server/chatbotService.js` |
| Twilio | `POST /2010-04-01/Accounts/<sid>/Messages.json` (10 s timeout) | `server/twilio.js` |

There is no custom backend server beyond these two functions. They hold the
Gemini and Twilio keys, check the caller's session with Supabase Auth, and
call the database as that member with the anon key — no service-role key is
used anywhere in this repository.

## 7. Authentication and authorisation

- **Authentication** — Supabase Auth with email + password (8+ characters),
  email confirmation, password reset by email link (the reset form opens only
  from a real recovery link), Google OAuth (followed by "Complete your
  profile" for a new account; Supabase links a Google login to an existing
  account with the same verified email), optional Turnstile bot check. **Two-step verification** with an authenticator app: set up in
  Settings (QR code or key), asked for at every log-in, required for
  coordinators. Sign-out falls back to a local sign-out when offline.
- **Authorisation** — Postgres row-level security on all 18 tables,
  column-level grants for the `authenticated` role, no table access for
  `anon`. Coordinator rights come from `coordinator_memberships`
  (server-provisioned) and need an `aal2` session. Accounts with two-step get
  nothing from a password-only session (restrictive policies).
- **Client routing** — `ProtectedRoute` sends signed-out users to `/login` with a
  same-origin return path (`safeRedirect`: never `//host` or `/\host`), and
  incomplete profiles to `/complete-profile`; signed-in users are redirected away from Login and
  Register; while a code is required, the code screen replaces every page.

## 8. Security implementation

- RLS everywhere; policies use `(select auth.uid())`; no `using (true)`.
- Two-step enforced in the database: `is_active_coordinator()` and
  `session_meets_mfa()`; the export and delete functions refuse a
  password-only session of a two-step account.
- Complete profile enforced in the database: `profile_is_complete()` closes
  the directory (restrictive policy) and every person-to-person RPC (through
  `p2p_caller()`), so skipping the form in the browser gains nothing.
- Encryption: TLS for all traffic (HSTS); Supabase encrypts disks; phone
  numbers and addresses are also encrypted per field (pgcrypto AES-256, key in
  Supabase Vault, migration 15) so dumps, backups, logs and wrong grants show
  only ciphertext. Passwords are bcrypt hashes kept by Supabase Auth.
- Column-level grants: browsers can never set `verified`, `is_admin`, points,
  badges, donation counts, review fields, or stage timestamps.
- `SECURITY DEFINER` functions pin `search_path`, check `auth.uid()` and
  revoke execute from `public`/`anon`; trigger functions are not callable.
- Abuse controls: request rate limit and duplicate suppression, advisory-lock
  serialisation, partner-application cap, idempotency keys, optional CAPTCHA.
- Privacy: directory shows name, blood group and city only, opt-in by default off, contact releases
  expire, identity-bound email, last-donation date never exposed; data export
  and account deletion for everyone.
- Front end: no `dangerouslySetInnerHTML`, same-origin redirects only, friendly
  errors (no raw database messages), stale-session guards, crash screen.
- Headers (`vercel.json`): Content-Security-Policy (`script-src 'self'
  https://challenges.cloudflare.com`, `frame-src` Turnstile only,
  `connect-src` pinned to the project's Supabase host and Nominatim,
  `frame-ancestors 'none'`), HSTS, `X-Content-Type-Options`,
  `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`,
  `Permissions-Policy`.
- Server functions: session required (`401` without one); input validated
  against allowlists (suggestion ids, page names, blood groups, lengths);
  limits per IP and per member, plus the database quota and SMS claim; the
  SMS text is built from the stored request, not from the browser's body; the
  app never adds profile or contact details to what Gemini sees, and the
  system instruction forbids inventing blood banks, phone numbers or donor
  details.
- Adults only, in the database: a date of birth under 18 or over 100 is
  refused by a trigger (the form checks it too).
- Secrets: the browser has only the public anon key; `GEMINI_API_KEY` and
  `TWILIO_*` exist only in Vercel and the git-ignored `.env`. The build and
  `npm run verify:vercel` fail if a `VITE_` variable holds such a secret.

## 9. Major features

| Feature | Highlights |
| --- | --- |
| Find blood | Red-cell compatibility, "can help" counts per group, city filter, local-first ordering, paging |
| Ask a donor | Request button on donor cards; Request blood page for up to 3 donors; IST deadline; per-donor results |
| Accept / decline | One tap for the donor; the requester is told to try another donor if declined |
| Contacts and chat | Tap-to-call, email, address if shared; live chat; block and report |
| Chat-style notifications | One row per person, unread counts, filter chips |
| Donor profile | Opt-in listing (hiding asks "Keep me listed / Yes, hide me"), location by GPS or list, private notes |
| Complete your profile | One-time form for Google sign-ups; same details and 18+ rule as email sign-up; enforced by the database |
| Notifications | Realtime pop-up, unread badge, mark read / mark all read |
| Two-step verification | QR-code setup, code at log-in, database-enforced, coordinator gate |
| Your data | JSON download of everything held; self-service account deletion with safety checks |
| English / தமிழ் | One-tap switch in the header and Settings, saved on the device, Tamil loaded on demand |
| Help and safety | Blood-compatibility guide, NBTC eligibility, 112/108 |
| B Connect Assist | Page-aware help, eligibility check, blood banks, emergency request to up to 3 donors, request status, "how do I…" answers, Gemini for typed questions (60 a day), English and Tamil |
| Emergency SMS (optional) | Coordinator SMS through Twilio after an assistant emergency request; one per member per hour |
| Fast start | Floating loader, no white screen, usable within 3 seconds |
| Sign-in experience | Card with original pointillist artwork, soft blended background, floating labels, working Google button, clear message when sign-in fails |

## 10. Environment variables and configuration

| Name | Required | Description |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Yes | Public anon/publishable key (RLS-protected) |
| `VITE_TURNSTILE_SITE_KEY` | No | Cloudflare Turnstile site key; turns on the bot check |
| `GEMINI_API_KEY` | No (server only) | Google AI Studio key; without it typed questions get a short "not available" reply |
| `GEMINI_MODEL` | No (server only) | Gemini model name; set one your key can use |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, `TWILIO_COORDINATOR_PHONE` | No (server only) | Emergency SMS to the on-call coordinator |

Set them in `.env` for local development (copy `.env.example`) and in the
hosting provider for production. **Never** use the service-role key in the
front end, and never give a server-only value a `VITE_` prefix (Vite would
publish it). Set the Turnstile site key in Vercel **before** adding its secret
key in Supabase (Authentication → Attack Protection), or every sign-in fails.
Other configuration: Supabase Auth URL configuration (Site URL and
`https://<domain>/**`), the Google provider (Client ID + Secret from a Google
Cloud "Web application" client whose redirect URI is
`https://<project-ref>.supabase.co/auth/v1/callback`), and the CSP host in
`vercel.json`.

## 11. Testing procedures and results

| Suite | Command | Result (2026-12-06) |
| --- | --- | --- |
| Lint | `npm run lint` | Clean |
| Translations | `npm run check:i18n` | 543 translated strings, 803 Tamil entries, none missing or unused |
| Unit, component, server, accessibility | `npm run test:run` | 254 / 254 passing (35 files) |
| Migration structure | `npm run verify:migrations` | 14 / 14 verified |
| Vercel configuration | `npm run verify:vercel` | 28 / 28 checks |
| Database behaviour (migrations) | `npm run test:db` | 241 / 241 checks passing, allowed and denied cases as real users |
| Single-file schema parity | `npm run test:all-in-one` | Identical in 10 catalog areas; re-runnable; 193 / 193 DB checks on it |
| Build | `npm run build` | Passing |
| Browser (end to end) | `npm run test:e2e` | 28 / 28 passing (14 flows × laptop 1280×610 and phone 375×667), fake Supabase. The "donor accepts" flow sometimes fails on a heavily loaded machine (timing); it passes on a normal run |
| Dependency audit | `npm audit` | 0 vulnerabilities |
| Live smoke test | `scripts/live-smoke-test.sql` | 37 / 37 PASS on the live project after migration 16 (7 Dec 2026), rolled back, no data left |

The browser tests cover: home and emergency numbers, protected-route
redirect, registration validation, forgot password, the Tamil switch (and the
English-only parts), log-in card fit, wrong then right password, the
two-step code, asking a donor from Find blood, a donor accepting then
calling and chatting, no page wider than a phone in Tamil, data download
plus account deletion, a failed Google sign-in landing on the login page
with a message, and a Google account being sent to "Complete your profile"
(also from the home page) and returning after saving. The assistant is
covered by component tests (launcher, panel, cards, intents, history,
contract between browser and server) and by server tests with a fake
`fetch` (session, validation, limits, quota, SMS claim and ordering).

CI (`.github/workflows/ci.yml`) runs two jobs on every pull request and every
push to `main`: **quality** (lint, translations, tests, migration and Vercel
checks, both DB suites, build) and **e2e** (Playwright with Chromium; the
report is uploaded when a test fails).

## 12. Deployment

1. **Database** — new project: run `supabase/supabase_all_in_one.sql` in the SQL
   Editor; existing project: `supabase link --project-ref <ref>` and
   `supabase db push`. Then run `scripts/live-smoke-test.sql`. Apply
   migration 7 together with the matching front end, after coordinators have
   set up two-step verification.
2. **Auth** — set Site URL and redirect URLs to the production domain; enable
   "Secure password change" and leaked-password protection; optionally add a
   Google OAuth client and Turnstile CAPTCHA.
3. **Front end (Vercel)** — import the repository; `vercel.json` already sets
   the framework (Vite), `npm ci`, `npm run build`, output `dist`, SPA routing
   (missing `/assets/*` return 404), caching and security headers. Add the
   environment variables for Production and Preview. On Vercel the build fails
   with a clear message if the Supabase ones are missing, do not match the
   CSP host, or a secret has a `VITE_` name. For the assistant and SMS, add
   the server-only variables (apply migration 14 first) and redeploy. Node 22.x/24.x (`engines`). Full guide: `docs/DEPLOY-VERCEL.md`.
   Note: the GitHub repository is linked to the owner's Vercel project on the
   Hobby plan, which only deploys commits by its own members.
4. **Before inviting real users** — add a support contact, get the Tamil
   reviewed, and connect error monitoring (see `docs/OPERATIONS.md`).

## 13. Known limitations and future improvements

Limitations:
- Person-to-person contact carries risks (harassment, payment offers): limits,
  blocking and reporting exist, but reports are reviewed by hand.
- CAPTCHA off until Turnstile keys are added.
- No support contact yet, although some pages mention "B Connect support".
- B Connect Assist: the per-minute limits live in memory per function
  instance (the daily limit is in the database); answers are general
  guidance and can be wrong, so the panel points to blood banks and 112/108
  for anything urgent; the default model name in the code is unverified, so
  `GEMINI_MODEL` should be set. AI answers are off until `GEMINI_API_KEY` is
  added in Vercel.
- Google's consent screen shows the Supabase address
  (`kkcwwbcmgvgmywsrvysj.supabase.co`); a custom auth domain is a paid add-on.
- Tamil translations need a native-speaker review; Hindi not started.
- Email-confirmation round trip has not been tested with a real inbox.
- The donor directory is loaded to the browser (paged, up to 10,000 rows) and
  filtered there; fine for the pilot, not for national scale.
- Alerts to members are in-app only (no SMS, WhatsApp or push); the only SMS
  goes to the on-call coordinator, and only once Twilio is configured.
- Supabase Free plan: no point-in-time recovery; projects pause when idle.

Future improvements:
- Admin screen for reviewing abuse reports.
- Push/SMS alerts so donors see requests when the app is closed.
- Server-side directory search and counts.
- SMS/WhatsApp/push notifications via Edge Functions; donation-interval reminders.
- Phone OTP sign-in; Hindi translation; installable PWA.
- Error monitoring (e.g. Sentry) for the front end and the two functions,
  uptime checks, privacy-friendly analytics.
- A usage view for the AI (`ai_usage`) to tune the daily limit and cost.

Done on 24 Nov 2026 (see `docs/IMPROVEMENT-PLAN.md`): Tamil interface with a
language switch; DPDP Act account deletion and data export; Cloudflare
Turnstile bot check (off until keys are set); authenticator-app two-step
verification enforced by the database; Playwright browser tests in CI; crash
screen (error boundary); `App.jsx` split into hooks; new pointillist sign-in
artwork on a soft blended background; phone layout (compact header,
icon-only bottom bar, tidy footer).

Done on 25–26 Nov 2026: person-to-person requests and chat (migrations 8–9);
donor names in Find blood (10–12) and your own entry hidden; one-tap hide
replaced by a confirmation; Google sign-in live, with a clear message when it
fails and a database-enforced "Complete your profile" step (13); deployment
to https://b-connects.vercel.app; all test data removed from the live
project.

Done on 6 Dec 2026: B Connect Assist (renamed and redesigned, page-aware
guidance, panel loaded on demand, per-account history cleared at sign-out);
Gemini only through a signed-in server function with caching, a JSON answer
schema and small token budgets; a database daily quota, a one-SMS-per-hour
claim and an 18+ date-of-birth rule (migration 14, applied live, smoke test
36 / 36); the emergency SMS endpoint now checks the session and the stored
request; a floating start-up loader capped at 3 seconds; the new "BC" logo
everywhere; the "Reviewed" filter and badges removed; tagline "Blood
donation, connected"; `npm audit` at 0.

Done on 7 Dec 2026: phone numbers and addresses encrypted in the database
(migration 15: AES-256 with a key made inside Supabase Vault, encrypting
triggers, write-only columns, `get_my_contact_details()`, the plain phone
removed from sign-up metadata). Tested in PGlite with real pgcrypto (241
database checks) and the browser suite; deployed first, then applied live on
7 Dec 2026 (all 4 profiles encrypted, smoke test 37 / 37, nothing left behind).
