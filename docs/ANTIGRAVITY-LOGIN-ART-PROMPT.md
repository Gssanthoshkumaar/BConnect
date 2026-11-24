# Prompt for Antigravity — B Connect sign-in artwork upgrade

> **Status (24 Nov 2026): done.** The new artwork is in `src/assets/auth/` (made by `scripts/generate_auth_art.py`) and `DawnArt` was removed. Afterwards, by the owner's choice, the blurred-art background was replaced with a soft neutral blend, so the parts of this prompt about a blurred background no longer apply.

Copy everything below the line into Antigravity.

---

You are working in the B Connect repository (React 19 + Vite 6 + Tailwind 3, no TypeScript). Read `CLAUDE.md` first and follow it. B Connect is a blood-donation coordination web app for India.

## Goal

Upgrade the **artwork** of the Log in and Sign up pages so it has the richness of the reference image ("Image 1": a dense pointillist / stippled landscape painting, made of thousands of small dots, with layered rolling hills, tall cypress trees, round bushes and small human figures, plus the same artwork blurred full-screen behind the card).

**Keep everything else exactly as it is now.** The current layout, the content, the fit-to-screen behaviour and the UX were designed on purpose and are tested. You are changing the picture, not the page.

## What exists now (do not redesign)

- `src/components/AuthCard.jsx` is the shared frame used by `LoginPage`, `RegisterPage`, `ForgotPasswordPage` and `ResetPasswordPage`:
  - full-screen blurred artwork behind everything (`fixed inset-0`, `blur-2xl`, `scale-110`, `bg-black/10` overlay);
  - one card: `bg-paper` (#FAF8F4), `rounded-[28px]`, `p-2.5`, big soft shadow, `max-w-[440px]` on phones and `md:max-w-[1040px] md:grid-cols-2` on desktop;
  - left cell: the artwork in a `rounded-[20px]` panel, **hidden on phones** (`hidden md:block`); right cell: the form.
- The artwork today is `src/components/DawnArt.jsx`, a canvas painted by `src/lib/dawnArt.js` (a pink-red sun, green hills, two cypress trees, a path, two small figures in red and blue walking towards the sun, a flower meadow).
- The form side: "← Back", the small line "Login to", the serif headline "Where Every Drop / Finds Its Way" (Source Serif 4), soft filled floating-label fields (`bg-field`), "Forgot password?", the red `Log in` button, "or" divider, "Continue with Google", "Don't have an account? Sign up", and the Terms of Use / Privacy Policy line.
- Sign up uses the same card with the headline "Become a Lifesaver" and more fields (full name, phone, email, password, confirm, date of birth, blood group, country, state, city).
- Fit to screen is already tuned and must not regress: Tailwind screens `short` (max-height 760px) and `tiny` (max-height 680px) tighten spacing so the whole card fits without scrolling on a 1280×610 Windows laptop and on a 375×667 phone.

## What to change

1. **Generate new artwork** in the style of Image 1 (dense stipple dots, visible dot texture, painterly depth, foreground / middle / background layers, soft light), but in **B Connect's own story and palette**, not Cohere's:
   - Palette: warm blood red (#DC2626 / #E11D48 family) as the accent (the sun, a few figures' clothes, poppy-like flowers), greens and sage for the hills, cream / peach sky, small touches of deep blue. Keep red as the accent, not the whole picture.
   - **Log in scene ("Where Every Drop Finds Its Way")**: the same idea as today — two small figures walking a path through rolling hills towards a large red sun, with cypress trees and a flower meadow — repainted with Image 1's density and depth (more layers of hills, round stippled bushes, a figure resting in the foreground is welcome).
   - **Sign up scene ("Become a Lifesaver")**: a matching companion painting in the same style and palette, e.g. figures arriving at a small village / hillside clinic at sunrise, or one figure handing another a red flower. Same horizon line and colours as the log-in art so moving between the pages feels continuous.
   - Optional: a third, calmer variant for Forgot / Reset password (same hills at early morning, no figures needed).
   - No text, letters, logos or watermarks inside the images. No real people or brands. Do not copy Image 1's composition or figures; take only its technique and richness.
2. **Asset sizes and formats** (generate, then optimise):
   - Card art: portrait about 4:5. Export 560×700 and 1120×1400 in **AVIF and WebP**, each ideally under 120 KB (1x) / 250 KB (2x).
   - Background: do not ship a second large image. Use a tiny version of the same art (about 48–64 px wide, under 3 KB, WebP) stretched full-screen with the existing `blur-2xl scale-110`, so it looks identical to Image 1's blurred background at almost no cost.
   - Save under `src/assets/auth/` (so Vite fingerprints them), with clear names like `login-art-1120.avif`. Keep the original generated PNGs out of the build (put them in `brand/` if you want to keep them).
3. **Swap the picture, not the layout**, in `AuthCard.jsx`:
   - Let `AuthCard` take an `art` prop (`'login' | 'register' | 'recovery'`) and pass it from each page.
   - Left panel: a `<picture>` with AVIF then WebP `srcset` (1x and 2x), `alt=""` and `aria-hidden="true"` (it is decorative), `width`/`height` set, `object-cover` filling the same `rounded-[20px]` panel, `decoding="async"`, `fetchpriority="high"` on Log in only.
   - **Phones must not download the large card art.** Put the image source inside `<source media="(min-width: 768px)" ...>` and give the fallback `<img>` a tiny placeholder, so the hidden panel never fetches the big file below `md`.
   - Background: the tiny image as a CSS background or `<img>` in the existing `fixed inset-0` layer, keeping `blur-2xl`, `scale-110` and the `bg-black/10` overlay.
   - Keep `DawnArt` only as the instant placeholder while the image loads (or remove it if the tiny blurred image already covers that); if you remove it, delete `DawnArt.jsx`, `dawnArt.js` and their test cleanly.
   - Keep the card's base colour (`bg-[#5F8A57]` page fallback) close to the new art's dominant colour so there is no flash.

## Must not change

- Page structure, text, field order, labels, buttons, links, validation, error messages, Google button behaviour, routing and redirects.
- The `short:` / `tiny:` / `md:` / `sm:` sizing on headings, fields, buttons and spacing. Check that the card still fits **without scrolling** at 1280×610, 1366×768, 1440×900, 375×667, 360×640 and 390×844.
- Accessibility: real labels, focus rings, 44px touch targets, `role="alert"` / `role="status"`, one `h1` per page, decorative art hidden from screen readers. Never put light red (`red-400`) behind small text.
- Security headers: the CSP in `vercel.json` only allows images from `'self' data: blob: https:`; keep all assets self-hosted, add no external image or font URLs, add **no new runtime dependency**.
- Author attribution stays in source header comments only (plain `/** */`, never `/*!`).

## Done means

1. `npm run check` passes (lint, unit and accessibility tests, database tests, build). Update or add tests: the art panel image is decorative (`aria-hidden`, empty alt), and each page passes the right `art` variant.
2. `npm run build` shows the new images fingerprinted in `dist/assets/`, and the Log in page's JavaScript is not bigger than before.
3. Look at Log in, Sign up, Forgot password and Reset password in a browser at 375×667 and 1280×610: no scrolling, no layout shift when the art loads, the blurred background matches the card art, and on phones the network tab shows no large art download.
4. Lighthouse on `/login`: Performance ≥ 90 mobile and ≥ 98 desktop, Accessibility 100.
5. Summarise what changed, the final asset sizes, and before / after screenshots at both sizes.
