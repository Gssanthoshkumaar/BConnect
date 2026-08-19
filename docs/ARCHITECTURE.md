# B Connect codebase guide

- `src/pages/`: route-level user flows.
- `src/components/`: reusable presentation and navigation components.
- `src/lib/`: client integrations, matching helpers, and pure validation logic.
- `supabase/migrations/`: the only maintained database schema source.
- `.github/workflows/`: pull-request and main-branch quality gates.
- `docs/`: operator-facing security, rollout, and architecture guidance.

Keep page components free of privileged data writes. New browser data access must use an explicitly reviewed RLS policy and must never expose personal contact details in a list or search result.
