# Brand source files

Original logo artwork and the intro video. They are kept here, outside
`public/`, so they are not copied into every deployment.

- `BC-Newlogo.png` — the current logo (owner's file, 6 Dec 2026): the "BC"
  blood-drop-in-hand symbol above the word "B-Connect", on a cream background.
- The other files are the earlier logo set and the intro video, kept for
  reference.

The site uses only small copies in `public/`, made from `BC-Newlogo.png` by
`python scripts/make_logo.py` (numpy + Pillow; it removes the cream background
and crops the symbol):

| File | Used for |
| --- | --- |
| `bc-mark-48.webp`, `bc-mark-96.webp`, `bc-mark-192.webp` | Header logo (`BrandLogo`, srcset) |
| `bc-mark-192.png` | Browser alert icon |
| `bc-favicon-32.png` | Browser tab |
| `bc-apple-touch-180.png` | Phone home-screen icon (white background) |

When the logo changes, replace the original here and run the script again.
