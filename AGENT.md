# AGENT.md — working on B Connect as an AI agent

This file tells AI coding agents (Claude Code, Codex, Copilot agents and
similar) how to work safely and consistently in this repository. CLAUDE.md is
the short reference (commands, architecture, standards); this file is the
procedure. If the two ever disagree, the stricter rule wins.

## 1. Ground rules

1. **Privacy and safety first.** B Connect handles health-adjacent personal
   data. Never widen what one user can see of another. Contact details are
   released only through the protected match workflow.
2. **The database is the authority.** UI checks are for usability; every rule
   that matters (who can read, write, change status, how often) is enforced by
   RLS, grants, triggers or `SECURITY DEFINER` functions.
3. **No secrets in the repository.** The browser uses only the public anon
   key. The server functions' keys (`GEMINI_API_KEY`, `TWILIO_*`) live only in
   `.env` (git-ignored) and Vercel's settings, never with a `VITE_` prefix.
4. **Ask before outward-facing actions:** applying SQL to the live Supabase
   project, changing Supabase Auth or dashboard settings, pushing to GitHub,
   or deploying. Approval for one action does not cover the next.
5. **Never test against live data destructively.** Do not create real
   accounts, requests or notifications on the live project. Use the PGlite
   harness, preview mode, or `scripts/live-smoke-test.sql` (rolled back).

## 2. Standard workflow for a change

1. **Understand.** Read the relevant page/component and its tests; check
   `src/lib/` for an existing helper before writing a new one.
2. **Plan small.** Prefer the minimal change that solves the problem. Keep
   files cohesive; move shared logic to `src/lib/`, shared UI to
   `src/components/`.
3. **Implement** following the coding standards in CLAUDE.md (IST dates,
   `friendlyError`, accessible forms, Tailwind tokens, lazy pages).
4. **Test** (section 4). Add or update tests in the same change.
5. **Verify in a browser.** `npm run build && npm run preview`, then check the
   affected pages at **375×667** (phone) and **1280×610** (Windows laptop at
   150% scaling): no horizontal scroll, nothing cut off, console clean.
   To see signed-out pages while signed in on `localhost:5173`, use the
   preview at `localhost:4173` (a separate origin with its own session).
6. **Run `npm run check`** and make sure it is fully green.
7. **Document** user-visible or operational changes (README, docs/OPERATIONS.md,
   PROJECT_REPORT.md) in the same change.

## 3. Database changes

1. Never edit an applied migration. Add a new file in `supabase/migrations/`
   named `<YYYYMMDDHHMMSS>_<snake_case>.sql`.
2. Write it to be **re-runnable**: `create table if not exists`, `add column if
   not exists`, `create or replace function`, `drop policy if exists` +
   `create policy`, guarded `do $$ … $$` blocks.
3. For each new table: enable RLS, `revoke all … from anon, authenticated`,
   then grant only the needed columns; add policies scoped with
   `(select auth.uid())`; index every foreign key.
4. For each function: `set search_path = public, pg_temp`; `security definer`
   only when required; revoke execute from `public, anon` (trigger functions
   also from `authenticated`); grant RPCs to `authenticated` explicitly.
5. Register the file in `scripts/verify-migrations.mjs`, add behaviour tests in
   `scripts/test-db.mjs`, and update `supabase/supabase_all_in_one.sql`.
6. Run `npm run test:db` and `npm run test:all-in-one`.
7. Applying to the live project requires the owner's explicit approval. After
   applying, record the migration in `supabase_migrations.schema_migrations`,
   run `scripts/live-smoke-test.sql`, and check the Security Advisor.

## 4. Testing procedure

| Layer | Tool | Where | Must cover |
| --- | --- | --- | --- |
| Pure logic | Vitest | `src/lib/*.test.js` | Every helper you add or change, edge cases |
| Components/pages | Vitest + Testing Library (jsdom) | `src/test/*.test.jsx` | User flows, error states, redirects |
| Accessibility | axe-core | `src/test/a11y.test.jsx` | Every page (signed out where needed) |
| Database | PGlite | `scripts/test-db.mjs` | Allowed **and** denied cases as real users |
| Schema parity | PGlite | `scripts/test-all-in-one.mjs` | Single file == migrations, re-runnable |
| Translations | Node | `scripts/check-translations.mjs` | Every `t('…')` has Tamil; nothing unused |
| Browser (end to end) | Playwright | `e2e/*.spec.js` | Real flows on the production build at 1280×610 and 375×667, fake Supabase |
| Server functions | Vitest (node) | `src/test/chatbotService.test.js`, `emergencyNotify.test.js`, `chatContract.test.js` | Auth, validation, limits, quota/claim RPCs, fake `fetch` only |
| Live (read-only) | SQL editor | `scripts/live-smoke-test.sql` | Ends in ROLLBACK; 37 checks |

Rules for tests:
- Mock `../lib/supabaseClient.js` and `../lib/authProviders.js`; tests must
  never reach the network.
- Use `renderWithAuth` / `makeAuth` from `src/test/renderWithAuth.jsx`.
  Note: `/login` and `/dashboard` are placeholder routes inside that helper —
  render pages under test at another path (e.g. `/sign-in`).
- Prefer queries by role and label (`getByRole`, `getByLabelText`); they double
  as accessibility checks.
- A failing test is a finding: fix the code (or the test, if the behaviour was
  intentionally changed) — never delete a test to get green.

## 5. Coding rules (summary)

- React 19 function components, hooks, React Router 7. No new global state
  library; use `AuthContext`.
- Data loaders guard against stale users (`isCurrentUser`) and expose
  `{ loading, error }` through `dataStatus`.
- Forms: visible labels (floating labels are fine), `aria-invalid`, focus the
  first invalid field, one `role="alert"` message, disabled submit while busy,
  idempotent submits.
- Times: India Standard Time everywhere (`APP_TIME_ZONE`).
- Styling: Tailwind tokens from `tailwind.config.js`; `short:`/`tiny:` for
  short windows; keep text contrast ≥ 4.5:1 (no coral `red-400` text).
- Performance: lazy routes, no blocking work over ~50 ms on the main thread
  self-hosted fonts, no large images in `public/`; images live in
  `src/assets/` (fingerprinted), with phone-sized fallbacks.
- Phones vs laptops: mobile-only tweaks use the default (unprefixed) classes
  and restore the laptop look with `sm:`/`md:` — never change the laptop
  layout when the owner asks for a phone fix.
- Errors to users go through `friendlyError`; log real failures with
  `console.warn`/`console.error` only.
- Text: every visible string through `t()` (`useT()` from `src/lib/i18n.js`),
  with its Tamil in `src/data/i18n/ta/`; run `npm run check:i18n`.
- Coordinator access in SQL always uses `public.is_active_coordinator(org)`,
  which requires a two-step (`aal2`) session.

## 6. Git and release procedure

1. Work on a branch when possible; `main` is the release branch.
2. Before committing: `git status` — no `.env`, `dist/`, `node_modules/`,
   `.claude/settings.local.json`, logs or scratch files. Scan the diff for
   keys (`eyJ…` JWTs, `sk_`, `service_role`, passwords).
3. `npm run check` must pass, and `npm run test:e2e` for anything a user sees.
4. Commit messages: imperative summary line, then a short body explaining why.
5. Push without `--force`; never rewrite published history; keep other
   branches (e.g. `codex/bconnect-production-foundation`) untouched.
6. After pushing, confirm the commit on GitHub and that CI is green.
7. Deployments: Vercel builds every push to `main` (production) and other
   branches (previews). Keep `vercel.json` passing `npm run verify:vercel`;
   see `docs/DEPLOY-VERCEL.md`.

## 7. Known context for agents

- The live Supabase project is shared with real users: read-only queries are
  fine for diagnosis; anything that writes needs approval.
- Google sign-in is on (OAuth client "B Connect web"); `GoogleButton` still
  checks `/auth/v1/settings` when clicked and explains the problem if the
  provider has been turned off.
- Since 2026-11-25 requests are person to person (owner's decision): no
  hospital approval. The hospital tables and `create_pilot_request` remain in
  the database but nothing in the app uses them.
- `brand/` holds original artwork (not shipped); `public/` must stay small.
- All 15 migrations are applied live (7–13 on 2026-11-25/26, 14 on
  2026-12-06, 15 on 2026-12-07, through the dashboard SQL editor, recorded in
  `supabase_migrations.schema_migrations`; live smoke test 37 / 37). New
  migrations still need the owner's approval. Migration 15 encrypts phone and
  address (key `bconnect_contact_key` in Supabase Vault; the owner keeps an
  offline copy). Never read or print the key yourself. Migration 16 (30
  waiting / 50 a day instead of 3 / 5) is not applied yet: owner approval first.
- B Connect Assist: `ChatBot.jsx` is only the launcher; the panel
  (`components/chat/`) loads on first open. Buttons, plain requests ("find
  O+ donors in Trichy"), safety notes and the question flows are handled in the
  browser (`chatIntents.js`, `chatAgent.js`, `chatFlows.js`); only other typed
  questions call `/api/chatbot`. Keep it that way: every Gemini call costs money. New
  suggestion ids go in `src/data/chatbotSuggestions.js` (the server accepts
  only those). Never put profile or contact details into a prompt.
- The live Supabase dashboard session in the built-in browser expires often;
  if the SQL editor asks to sign in again, ask the owner rather than retrying.
- A test account "Claude" exists on the live project for agent testing; it
  is set to Unavailable so it never shows in Find blood. Never type its
  password: the owner signs in.
- The GitHub repo is linked to the owner's Vercel project (Hobby plan), which
  only deploys commits by its own members; see `docs/DEPLOY-VERCEL.md`.
- The owner decides the language rules: sign-in pages, the header tagline and
  city picker, the footer and the home badge stay English; everything else
  follows the English/தமிழ் switch.
