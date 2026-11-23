import { describe, expect, it, vi } from 'vitest'
import { FIGURES, PALETTE, paintDawn, sceneColor, seededRandom } from './dawnArt.js'

describe('Dawn artwork', () => {
  it('places the sun in the sky, the field below and both walkers on the path', () => {
    expect(sceneColor(0.66, 0.32)).toEqual(PALETTE.sunCore)
    expect(sceneColor(0.05, 0.05)).not.toEqual(PALETTE.sunCore)
    const [donor, family] = FIGURES
    expect(sceneColor(donor.x, donor.y - 0.03)).toEqual(PALETTE.donor)
    expect(sceneColor(family.x, family.y - 0.03)).toEqual(PALETTE.family)
  })

  it('is deterministic and paints with dots', () => {
    expect(seededRandom(7)()).toBe(seededRandom(7)())
    const ctx = { fillRect: vi.fn(), beginPath: vi.fn(), arc: vi.fn(), fill: vi.fn(), set fillStyle(v) { this.last = v } }
    const dots = paintDawn(ctx, 200, 250, { density: 40 })
    expect(dots).toBeGreaterThan(1000)
    expect(ctx.arc).toHaveBeenCalledTimes(dots)
    expect(paintDawn(null, 200, 250)).toBe(0)
  })
})
