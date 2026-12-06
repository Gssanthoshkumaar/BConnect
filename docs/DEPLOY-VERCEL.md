# Deploying B Connect on Vercel

B Connect is a static single-page app (Vite + React) that talks directly to
Supabase, so Vercel mostly builds it and serves the files; two small serverless
functions in `api/` (code in `server/`) run B Connect Assist's AI answers and the
optional SMS alert. Everything Vercel
needs is already in the repository:

| File | What it sets up |
| --- | --- |
| `vercel.json` | Framework (Vite), `npm ci`, `npm run build`, output `dist`; SPA routing (every page serves `index.html`, but missing `/assets/*` files return 404 and `/api/*` goes to the serverless functions); a 25-second limit for `api/*.js`; caching (hashed assets 1 year, logos and icons 7 days); security headers (CSP, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy, COOP) |
| `.vercelignore` | Leaves docs, SQL, scripts, tests and brand originals out of the deployment upload |
| `package.json` → `engines.node` | Node 22.x, 24.x or 26.x. Vercel uses the newest allowed major, so it must include the version chosen in Project Settings → Node.js Version (26.x), or Vercel overrides that setting |
| `vite.config.js` | On Vercel, **stops the build** if the Supabase variables are missing or do not match the CSP; adds a `preconnect` to Supabase for a faster first load |

## 1. Before you start

- The Supabase database is ready (all 15 migrations are applied to project
  `kkcwwbcmgvgmywsrvysj`; the AI and SMS functions need migration 14; migration
  15 encrypts phone numbers and addresses). For a future migration that closes
  columns the browser reads, deploy the code first, then migrate. For a brand-new Supabase project, run
  `supabase/supabase_all_in_one.sql` in its SQL Editor first.
- You have the project's **URL** and **anon (publishable) key** from
  Supabase → Project Settings → API. Never use the `service_role` key.

## 2. Import the project

1. Sign in at [vercel.com](https://vercel.com) with GitHub.
2. **Add New → Project → Import** the `B-Connect` repository.
   - The repository is private and owned by `santhoshk4255-dev`. If it does not
     appear in the list, the owner must allow the Vercel GitHub App to access it
     (GitHub → Settings → Applications → Vercel → Repository access), or deploy
     from a local copy with the Vercel CLI (`npx vercel`, then `npx vercel --prod`).
3. Vercel reads `vercel.json`, so the framework, install and build commands and
   the output directory are filled in for you. Leave them as they are.

## 3. Environment variables

In **Settings → Environment Variables**, add both for **Production** and
**Preview** (and Development if you use `vercel dev`):

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://kkcwwbcmgvgmywsrvysj.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | the anon / publishable key from Supabase |
| `VITE_TURNSTILE_SITE_KEY` | optional: Cloudflare Turnstile site key (bot check) |

These are build-time values (Vite inlines them), so **redeploy after changing
them**. If they are missing, the build fails with a message telling you what to
add — the site is never published in a silent "preview mode".

> **Bot check (optional).** Create a free Turnstile widget at Cloudflare
> (domain `b-connects.vercel.app`, mode *Managed*). Put its **site key** in
> `VITE_TURNSTILE_SITE_KEY` and redeploy **first**; only then add the
> **secret key** in Supabase → Authentication → Attack Protection → CAPTCHA
> (provider Turnstile). In the other order every sign-in, sign-up and reset
> fails until the site key is live.

### Server-only variables (AI assistant and SMS alerts)

The serverless functions in `api/` (`/api/chatbot`, `/api/emergency-notify`)
read these at run time. Add them in the same place (**Settings → Environment
Variables**, Production and Preview) with **exactly these names — never a
`VITE_` prefix**. Vite copies every `VITE_*` variable into the public browser
bundle, so the Vercel build and `npm run verify:vercel` fail if a variable
named `VITE_*` contains `GEMINI`, `TWILIO`, `SERVICE_ROLE` or `SECRET`.

| Name | Value |
| --- | --- |
| `GEMINI_API_KEY` | Google AI Studio API key for B Connect Assist |
| `GEMINI_MODEL` | Gemini model name your key can use (recommended; the fallback default in `server/chatbotService.js` has not been checked against a live key) |
| `TWILIO_ACCOUNT_SID` | optional: Twilio account SID (emergency SMS) |
| `TWILIO_AUTH_TOKEN` | optional: Twilio auth token |
| `TWILIO_PHONE_NUMBER` | optional: the Twilio number SMS are sent from |
| `TWILIO_COORDINATOR_PHONE` | optional: the on-call coordinator's phone that receives the SMS |

These are not build-time values, but Vercel only gives new values to new
deployments, so **redeploy after adding or changing them**.

- **Without `GEMINI_API_KEY`** B Connect Assist still works: its buttons
  (eligibility check, blood banks, emergency request, my requests, "how do
  I…" answers, open a page) run in the browser, and a typed question gets a
  short "I can't answer typed questions just now" reply. No AI call is made.
- **AI answers need a signed-in member.** `/api/chatbot` checks the caller's
  Supabase session (with the anon key) and answers `401` without one. Limits:
  120 calls a minute per IP, 8 questions a minute per account (both in memory,
  per function instance), and **60 questions a day per account, counted in the
  database** (`consume_ai_quota`, migration 14) so every instance shares it.
  Only a question that really calls Gemini is counted; repeated common
  questions are answered from a 6-hour cache. If the quota function is
  missing or fails, the function answers `503`, so apply migration 14 before
  adding the key.
- **Cost controls.** Each call sends a short system instruction, at most the
  last 4 turns (2,000 characters), and asks for a small JSON answer
  (300 output tokens), with a 10-second timeout.
- **Without the Twilio variables** emergency requests still reach donors; only
  the coordinator SMS is skipped. An SMS is sent only for a signed-in member
  whose own request is still waiting and was made in the last 15 minutes, at
  most one per member per hour (`claim_emergency_alert`, migration 14). The
  text is built from the stored request, never from what the browser sends.
- Both functions are limited to 25 seconds (`functions` in `vercel.json`),
  and `/api/*` is never rewritten to `index.html`.

> Using a different Supabase project? Change both `connect-src` entries in
> `vercel.json` (`https://<ref>.supabase.co` and `wss://<ref>.supabase.co`) to
> the new project, or the build will stop with an explanation. `npm run
> verify:vercel` checks this locally.

## 4. Deploy

Click **Deploy**. Every push to `main` then deploys to production, and every
other branch or pull request gets its own preview URL.

## 5. Connect Supabase Auth to the new address

In Supabase → **Authentication → URL Configuration**:

1. **Site URL:** your production address, e.g. `https://b-connects.vercel.app`
   or your custom domain.
2. **Redirect URLs:** add
   - `https://<your-domain>/**`
   - `https://*-<your-vercel-team>.vercel.app/**` (preview deployments)
   - keep `http://localhost:5173/**` and `http://localhost:4173/**` for local work.

Without this, confirmation and password-reset emails send people to localhost.
Also recommended (Authentication → Providers → Email): turn on **Secure password
change** and **leaked password protection**. For Google sign-in, add a Google
OAuth client under Providers → Google; the login page detects it automatically.

## 6. Custom domain (optional)

Vercel → Project → **Settings → Domains** → add your domain and follow the DNS
instructions. HTTPS is automatic. Then update the Supabase Site URL (step 5).

## 7. Check the live site

- Open `https://<your-domain>/dashboard` directly — it should load the app
  (SPA routing), not a 404.
- Sign up with a real inbox and open the confirmation email; log in and out.
- Security headers: `curl -I https://<your-domain>` should list
  `content-security-policy`, `strict-transport-security` and
  `x-frame-options: DENY`.
- Browser console on the production URL should be free of CSP errors.
- Open B Connect Assist (the round button at the bottom right): its buttons
  should answer at once. With `GEMINI_API_KEY` set, sign in and type a
  question; the Vercel function log shows any error.
- Optional: run Lighthouse (expected: Performance 90+, Accessibility 100).

## Notes

- **Vercel Toolbar on previews:** the toolbar's script comes from
  `vercel.live`, which the strict CSP blocks. Preview pages work normally; to
  avoid console warnings, turn the toolbar off in Project → Settings → General.
- **Analytics:** none are included. If you add Vercel Analytics or Speed
  Insights, extend `script-src`/`connect-src` in `vercel.json` accordingly.
- **Caching:** `index.html` is always revalidated (Vercel default), so visitors
  get new releases immediately; hashed files under `/assets` are cached for a
  year and never change.
- **New deployments and open tabs:** each deployment replaces the hashed page
  files. If someone has the site open during a deploy and then opens another
  page, the app reloads itself once onto the new version
  (`src/lib/staleBuild.js`) instead of showing a blank screen.
- **Rollback:** Vercel → Deployments → pick an earlier deployment → *Promote to
  Production*.
