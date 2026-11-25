// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { useAppData } from '../lib/useAppData.js'

// Requests loads resolve only when the test says so, to replay a slow load
// finishing after a newer one.
const pending = vi.hoisted(() => ({ loads: [] }))
vi.mock('../lib/supabaseClient.js', () => {
  const session = { user: { id: 'me', user_metadata: {} }, access_token: 'x' }
  const list = (table) => {
    const chain = {
      select: () => chain, eq: () => chain, or: () => chain, order: () => chain, limit: () => chain, range: () => chain,
      maybeSingle: async () => ({ data: { id: 'me', full_name: 'Asha' }, error: null }),
      then: (resolve, reject) => {
        if (table !== 'donation_requests') return Promise.resolve({ data: [], error: null }).then(resolve, reject)
        return new Promise((done) => pending.loads.push(done)).then(resolve, reject)
      },
    }
    return chain
  }
  const channel = { on: () => channel, subscribe: () => channel }
  return {
    isSupabaseConfigured: true,
    supabase: {
      from: list,
      channel: () => channel,
      removeChannel: () => {},
      auth: {
        getSession: async () => ({ data: { session } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
        mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null }) },
      },
    },
  }
})

afterEach(cleanup)

describe('list loading', () => {
  it('never lets an older, slower load overwrite newer requests', async () => {
    const { result } = renderHook(() => useAppData())
    await waitFor(() => expect(pending.loads.length).toBe(1))
    // A refresh right after an action starts a second load.
    act(() => { result.current.refreshRequests() })
    await waitFor(() => expect(pending.loads.length).toBe(2))
    const [older, newer] = pending.loads
    await act(async () => { newer({ data: [{ id: 'r1', status: 'ACCEPTED' }], error: null }) })
    await act(async () => { older({ data: [{ id: 'r1', status: 'PENDING' }], error: null }) })
    expect(result.current.requests).toEqual([{ id: 'r1', status: 'ACCEPTED' }])
  })
})
