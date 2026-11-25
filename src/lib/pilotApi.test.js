import { describe, expect, it } from 'vitest'
import { markNotificationsRead, newIdempotencyKey } from './pilotApi.js'

describe('notification helpers', () => {
  it('makes a fresh UUID for every request, so retries are recognised', () => {
    const a = newIdempotencyKey()
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(newIdempotencyKey()).not.toBe(a)
  })

  it('marks only the signed-in user’s unread notifications as read', async () => {
    const calls = []
    const builder = {
      update: (v) => { calls.push(['update', v]); return builder },
      eq: (k, v) => { calls.push(['eq', k, v]); return builder },
      in: (k, v) => { calls.push(['in', k, v]); return builder },
      then: (resolve) => resolve({ error: null }),
    }
    await markNotificationsRead('user-1', ['n1', 'n2'], { from: () => builder })
    expect(calls).toEqual([
      ['update', { status: 'read' }],
      ['eq', 'user_id', 'user-1'],
      ['eq', 'status', 'unread'],
      ['in', 'id', ['n1', 'n2']],
    ])
  })
})
