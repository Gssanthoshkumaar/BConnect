import { describe, expect, it } from 'vitest'
import { canTransition, nextCoordinatorStatus, statusLabel } from './pilotWorkflow.js'

describe('pilot request lifecycle', () => {
  it('allows only the documented coordinator transitions', () => {
    expect(canTransition('DRAFT', 'REVIEWED')).toBe(true)
    expect(canTransition('REVIEWED', 'MATCHED')).toBe(true)
    expect(canTransition('MATCHED', 'FULFILLED')).toBe(false)
    expect(canTransition('FULFILLED', 'REVIEWED')).toBe(false)
  })

  it('presents the next action and a human-readable status', () => {
    expect(nextCoordinatorStatus('MATCHED')).toBe('CONFIRMED')
    expect(statusLabel('DRAFT')).toBe('Awaiting coordinator review')
  })
})
