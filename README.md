# B Connect

B Connect is a React/Vite prototype for protected blood-donation coordination. It is not approved for public launch. The current release foundation keeps donor discovery pseudonymous and requires a verified blood-bank or hospital coordinator before real-world matching.

## Local development

1. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. Install dependencies with `npm install`.
3. Start the site with `npm run dev`.
4. Run the quality gate with `npm run check`.

## Database

Schema changes are versioned in `supabase/migrations/`. Do not run the deprecated root SQL setup files. See [operations guidance](docs/OPERATIONS.md) before applying the migration to a Supabase project.

## Safety commitments

- No public donor phone numbers, emails, addresses, dates of birth, or medical notes.
- No client-side SMS endpoint.
- No browser-managed admin, verification, reward, history, or coordinator permissions.
- Do not publicly launch until the verified-partner pilot gate in `docs/OPERATIONS.md` is complete.

## Pilot workflow

The application contains a consent-gated request flow and a coordinator workspace. These screens become operational only after the Supabase owner applies both migrations and a trusted server-side operator provisions a verified partner and coordinator membership. See [the pilot design](docs/PILOT_COORDINATION_DESIGN.md) and [operations guide](docs/OPERATIONS.md).
