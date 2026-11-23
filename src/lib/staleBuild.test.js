import { describe, expect, it, vi } from 'vitest'
import { installStaleBuildRecovery, shouldReloadForStaleBuild } from './staleBuild.js'

function memoryStorage() {
  const data = new Map()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }
}

describe('stale build recovery', () => {
  it('reloads once, then not again within 30 seconds (no reload loop)', () => {
    const storage = memoryStorage()
    expect(shouldReloadForStaleBuild(storage, 1_000_000)).toBe(true)
    expect(shouldReloadForStaleBuild(storage, 1_010_000)).toBe(false)
    expect(shouldReloadForStaleBuild(storage, 1_040_001)).toBe(true)
  })

  it('still reloads when storage is unavailable', () => {
    const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
    expect(shouldReloadForStaleBuild(blocked, 5)).toBe(true)
    expect(shouldReloadForStaleBuild(null, 5)).toBe(true)
  })

  it('reloads the page when Vite reports a missing chunk', () => {
    const listeners = {}
    const target = {
      addEventListener: (type, fn) => { listeners[type] = fn },
      sessionStorage: memoryStorage(),
      location: { reload: vi.fn() },
    }
    installStaleBuildRecovery(target)
    const event = { preventDefault: vi.fn() }
    listeners['vite:preloadError'](event)
    expect(target.location.reload).toHaveBeenCalledTimes(1)
    expect(event.preventDefault).toHaveBeenCalled()
    listeners['vite:preloadError']({ preventDefault: vi.fn() })
    expect(target.location.reload).toHaveBeenCalledTimes(1)
  })
})
