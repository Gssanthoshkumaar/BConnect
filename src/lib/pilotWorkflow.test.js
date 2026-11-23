import { describe, expect, it } from 'vitest'
import { nextCoordinatorStatus, statusLabel } from './pilotWorkflow.js'

describe('pilot request lifecycle', () => {
  it('offers only the documented next coordinator step', () => {
    expect(nextCoordinatorStatus('DRAFT')).toBe('REVIEWED')
    expect(nextCoordinatorStatus('OPEN')).toBe('REVIEWED')
    expect(nextCoordinatorStatus('REVIEWED')).toBe('MATCHED')
    expect(nextCoordinatorStatus('CONFIRMED')).toBe('FULFILLED')
    expect(nextCoordinatorStatus('FULFILLED')).toBeNull()
    expect(nextCoordinatorStatus('CANCELLED')).toBeNull()
  })

  it('presents the next action and a human-readable status', () => {
    expect(nextCoordinatorStatus('MATCHED')).toBe('CONFIRMED')
    expect(statusLabel('DRAFT')).toBe('Awaiting coordinator review')
  })
})
