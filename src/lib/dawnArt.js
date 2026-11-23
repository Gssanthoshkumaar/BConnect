// "Dawn" — B Connect's own pointillist artwork, painted on a canvas.
//
// A rising red sun (the drop of life) over Indian hills at dawn, with two
// people walking towards each other on a path: a donor and a family in need,
// connected. It is drawn as thousands of small dots, so it stays sharp at any
// size and costs a few kilobytes instead of an image download.
//
// sceneColor() describes the picture; paintDawn() renders it as dots.

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

export const PALETTE = {
  skyTop: hex('#F3C3AE'),
  skyLow: hex('#FFF0DA'),
  sunCore: hex('#DF1827'),
  sunRim: hex('#F84464'),
  glow: hex('#FBD0B4'),
  farHill: hex('#A8C79D'),
  midHill: hex('#6E9D66'),
  field: hex('#4D7C45'),
  fieldLight: hex('#7FA45A'),
  flowerGold: hex('#E9C46A'),
  flowerRed: hex('#F84464'),
  path: hex('#E8B97C'),
  pathEdge: hex('#C99155'),
  tree: hex('#2E5A39'),
  treeLight: hex('#3F7347'),
  skin: hex('#6B3F2A'),
  donor: hex('#DF1827'),
  family: hex('#2F4E6F'),
}

const mix = (a, b, t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * Math.min(1, Math.max(0, t)))

// Deterministic random numbers, so the picture is identical on every load.
export function seededRandom(seed) {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

const farHorizon = (x) => 0.47 + 0.035 * Math.sin(6 * x + 0.6) + 0.018 * Math.sin(13 * x)
const midHorizon = (x) => 0.59 + 0.05 * Math.sin(4.2 * x + 2.1) + 0.014 * Math.sin(17 * x + 1)
const nearHorizon = (x) => 0.75 + 0.035 * Math.sin(3.1 * x + 4)
const pathCentre = (y) => 0.56 - 0.24 * ((y - 0.6) / 0.4) + 0.045 * Math.sin(y * 14)
const pathHalfWidth = (y) => 0.008 + 0.11 * Math.pow(Math.max(0, (y - 0.6) / 0.4), 1.4)

const TREES = [
  { x: 0.1, y: 0.47, rx: 0.03, ry: 0.11 },
  { x: 0.17, y: 0.52, rx: 0.045, ry: 0.06 },
  { x: 0.84, y: 0.56, rx: 0.06, ry: 0.07 },
  { x: 0.93, y: 0.5, rx: 0.028, ry: 0.1 },
]

// Two walkers on the path, standing on it at these heights.
export const FIGURES = [
  { y: 0.79, side: -1, body: 'donor' },
  { y: 0.81, side: 1, body: 'family' },
].map((f) => ({ ...f, x: pathCentre(f.y) + f.side * 0.05 }))

function inEllipse(x, y, cx, cy, rx, ry, aspect) {
  const dx = ((x - cx) * aspect) / (rx * aspect)
  const dy = (y - cy) / ry
  return dx * dx + dy * dy <= 1
}

/** Colour of the scene at normalised point (x, y); aspect = width / height. */
export function sceneColor(x, y, aspect = 0.8) {
  // People (drawn on top of everything else)
  for (const f of FIGURES) {
    const head = 0.012
    const hx = (x - f.x) * aspect
    const hy = y - (f.y - 0.078)
    if (hx * hx + hy * hy <= head * head) return PALETTE.skin
    if (Math.abs((x - f.x) * aspect) <= 0.018 && y >= f.y - 0.066 && y <= f.y) {
      return PALETTE[f.body]
    }
  }

  // Trees
  for (const t of TREES) {
    if (inEllipse(x, y, t.x, t.y, t.rx / aspect, t.ry, aspect)) {
      return mix(PALETTE.tree, PALETTE.treeLight, (y - (t.y - t.ry)) / (2 * t.ry))
    }
  }

  // Land, nearest first
  if (y >= midHorizon(x) && y >= 0.6) {
    const half = pathHalfWidth(y)
    const d = Math.abs(x - pathCentre(y))
    if (d <= half) return d > half * 0.75 ? PALETTE.pathEdge : PALETTE.path
  }
  if (y >= nearHorizon(x)) return mix(PALETTE.fieldLight, PALETTE.field, (y - 0.75) / 0.25)
  if (y >= midHorizon(x)) return mix(PALETTE.midHill, PALETTE.fieldLight, (y - 0.59) / 0.3)
  if (y >= farHorizon(x)) return mix(PALETTE.farHill, PALETTE.midHill, (y - 0.47) / 0.2)

  // Sun and sky
  const sx = (x - 0.66) * aspect
  const sy = y - 0.32
  const d = Math.sqrt(sx * sx + sy * sy)
  if (d <= 0.085) return mix(PALETTE.sunCore, PALETTE.sunRim, d / 0.085)
  const sky = mix(PALETTE.skyTop, PALETTE.skyLow, y / 0.5)
  return d <= 0.2 ? mix(PALETTE.glow, sky, (d - 0.085) / 0.115) : sky
}

const isField = (x, y) => y >= midHorizon(x) && Math.abs(x - pathCentre(y)) > pathHalfWidth(y)

/**
 * Paints the scene as dots onto a 2D canvas context of the given pixel size,
 * yielding after every row so a caller can spread the work over several
 * frames (no long main-thread task). Returns the number of dots drawn.
 * `density` is the number of dot columns across the longer side.
 */
export function* dawnStrokes(ctx, width, height, { seed = 7, density = 170 } = {}) {
  if (!ctx || width < 2 || height < 2) return 0
  const rand = seededRandom(seed)
  const aspect = width / height
  const step = Math.max(width, height) / density
  const colour = ([r, g, b], jitter = 16) => {
    const n = (rand() - 0.5) * jitter
    return `rgb(${Math.round(r + n + (rand() - 0.5) * 6)},${Math.round(g + n + (rand() - 0.5) * 6)},${Math.round(b + n + (rand() - 0.5) * 6)})`
  }

  // Underpainting, so no paper shows between the dots.
  const block = step * 2
  for (let py = 0; py < height; py += block) {
    for (let px = 0; px < width; px += block) {
      ctx.fillStyle = colour(sceneColor((px + block / 2) / width, (py + block / 2) / height, aspect), 6)
      ctx.fillRect(px, py, block + 1, block + 1)
    }
    yield
  }

  // Dots
  let dots = 0
  const dot = (px, py, rgb, radius, jitter) => {
    ctx.fillStyle = colour(rgb, jitter)
    ctx.beginPath()
    ctx.arc(px, py, radius, 0, Math.PI * 2)
    ctx.fill()
    dots += 1
  }
  for (let py = 0; py < height; py += step) {
    for (let px = 0; px < width; px += step) {
      for (let k = 0; k < 2; k += 1) {
        const x = px + (rand() - 0.25) * step
        const y = py + (rand() - 0.25) * step
        const nx = x / width
        const ny = y / height
        let rgb = sceneColor(nx, ny, aspect)
        if (isField(nx, ny) && ny > 0.68) {
          const r = rand()
          if (r < 0.06) rgb = PALETTE.flowerGold
          else if (r < 0.085) rgb = PALETTE.flowerRed
        }
        dot(x, y, rgb, step * (0.5 + rand() * 0.25), 22)
      }
    }
    yield
  }

  // A finer pass over the two people so their shapes read clearly.
  const fine = step / 2.2
  for (const f of FIGURES) {
    const left = (f.x - 0.05 / aspect) * width
    const right = (f.x + 0.05 / aspect) * width
    for (let py = (f.y - 0.1) * height; py < (f.y + 0.01) * height; py += fine) {
      for (let px = left; px < right; px += fine) {
        const x = px + (rand() - 0.5) * fine
        const y = py + (rand() - 0.5) * fine
        const rgb = sceneColor(x / width, y / height, aspect)
        if (rgb === PALETTE.skin || rgb === PALETTE[f.body]) dot(x, y, rgb, fine * 0.65, 14)
      }
    }
    yield
  }
  return dots
}

/** Paints the whole scene at once (used by tests and small canvases). */
export function paintDawn(ctx, width, height, options) {
  const strokes = dawnStrokes(ctx, width, height, options)
  let result = strokes.next()
  while (!result.done) result = strokes.next()
  return result.value
}
