# B Connect codebase guide

A short map (updated 2026-12-06). PROJECT_REPORT.md has the full picture and
CLAUDE.md the rules.

- `src/App.jsx`: providers, error boundary, the floating start-up loader
  (`SplashScreen` → `Preloader`, at most 3 s), the two-step gate, routes
  (`src/components/AppRoutes.jsx`) and the B Connect Assist launcher.
- `src/pages/`: one lazy-loaded component per route (16).
- `src/components/`: shared UI (PageShell, AuthCard, BrandLogo, Preloader,
  dialogs, settings sections). `src/components/chat/`: the assistant panel and
  its cards, downloaded only when someone opens it.
- `src/lib/`: data hooks (`useAppData`, `useLocationSetting`, `useChatHistory`),
  Supabase calls (`p2pApi`, `accountApi`, `mfa`, `chatbotApi`), pure helpers
  (`utils`, `validation`, `chatIntents`, `i18n`).
- `src/data/`: static content (hospitals, blood banks, quotes, assistant
  answers and suggestion ids) and the Tamil dictionary (`i18n/ta/`).
- `api/` + `server/`: the two Vercel functions. `api/*.js` are thin handlers;
  `server/` holds the logic (session check, validation, limits, Gemini,
  Twilio) so the dev server and tests use the same code.
- `supabase/migrations/`: the only maintained database schema source;
  `supabase/supabase_all_in_one.sql` is the same final schema in one file.
- `scripts/`: database tests (PGlite), migration and Vercel verifiers,
  translation checker, live smoke test, art and logo generators.
- `e2e/`: Playwright tests with a fake Supabase.
- `.github/workflows/`: pull-request and main-branch quality gates.
- `docs/`: deployment, operations, and dated audits and plans.

Keep page components free of privileged data writes. New browser data access must use an explicitly reviewed RLS policy and must never expose personal contact details in a list or search result. Server functions call the database as the signed-in member (anon key + their token), never with a service-role key.
