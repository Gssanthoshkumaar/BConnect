"""Builds the site's logo files from the owner's brand/BC-Newlogo.png (2026-12-06).

Run from the repository root:  python scripts/make_logo.py   (numpy + Pillow; dev only)

- Removes the cream background with a soft edge (no halo).
- Crops the "BC" symbol (blood drop in a hand), which sits above the word
  "B-Connect" in the original, for the header and icons.
- Writes small WebP/PNG files under public/ at the sizes the site uses.
"""
import os

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'brand', 'BC-Newlogo.png')
OUT = os.path.join(ROOT, 'public')

a = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32)
h, w, _ = a.shape

# Background colour: median of a band along the edges (slightly uneven cream).
band = np.concatenate([a[:40].reshape(-1, 3), a[-40:].reshape(-1, 3), a[:, :40].reshape(-1, 3), a[:, -40:].reshape(-1, 3)])
bg = np.median(band, axis=0)
dist = np.sqrt(((a - bg) ** 2).sum(axis=2))
LOW, HIGH = 22.0, 70.0  # close to the background → transparent, with a soft ramp
alpha = np.clip((dist - LOW) / (HIGH - LOW), 0, 1)
# Take the background back out of half-transparent edge pixels so edges stay crisp.
keep = np.maximum(alpha, 1e-3)[..., None]
rgb = np.clip((a - bg * (1 - keep)) / keep, 0, 255)
full = Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), 'RGBA')


def square_crop(img, pad_ratio=0.04):
    x0, y0, x1, y1 = img.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox()
    half = max(x1 - x0, y1 - y0) // 2
    half += int(2 * half * pad_ratio)
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    canvas = Image.new('RGBA', (2 * half, 2 * half), (0, 0, 0, 0))
    canvas.paste(img.crop((cx - half, cy - half, cx + half, cy + half)), (0, 0))
    return canvas


# The symbol is above the word: split at the first wide empty band of rows.
rows = np.where((np.asarray(full.getchannel('A')) > 40).any(axis=1))[0]
gaps = np.where(np.diff(rows) > 40)[0]
split = int((rows[gaps[0]] + rows[gaps[0] + 1]) / 2) if len(gaps) else h
symbol = square_crop(full.crop((0, 0, w, split)))


def save(img, name, size, fmt):
    path = os.path.join(OUT, name)
    out = img.resize((size, size), Image.LANCZOS)
    if fmt == 'webp':
        out.save(path, 'WEBP', quality=90, method=6)
    else:
        out.save(path, 'PNG', optimize=True)
    print(f'{name}: {os.path.getsize(path)} bytes')


for s in (48, 96, 192):
    save(symbol, f'bc-mark-{s}.webp', s, 'webp')  # header (BrandLogo srcset)
save(symbol, 'bc-mark-192.png', 192, 'png')  # browser alert icon
save(symbol, 'bc-favicon-32.png', 32, 'png')  # browser tab

# Home-screen icon on white: iPhones fill a transparent icon with black.
touch = Image.new('RGBA', (180, 180), (255, 255, 255, 255))
touch.alpha_composite(symbol.resize((151, 151), Image.LANCZOS), (14, 14))
touch_path = os.path.join(OUT, 'bc-apple-touch-180.png')
touch.convert('RGB').save(touch_path, 'PNG', optimize=True)
print(f'bc-apple-touch-180.png: {os.path.getsize(touch_path)} bytes')
