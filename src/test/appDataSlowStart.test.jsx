// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { STARTUP_WAIT_MS, useAppData } from '../lib/useAppData.js'

// A slow Supabase: the session is on the device, but the profile request never
// answers (on 6 Dec 2026 every request took about 6 s).
vi.mock('../lib/supabaseClient.js', () => {
  const session = { user: { id: 'me', user_metadata: {} }, access_token: 'x' }
  const list = () => {
    const chain = {
      select: () => chain, eq: () => chain, or: () => chain, order: () => chain, limit: () => chain, range: () => chain,
      maybeSingle: () => new Promise(() => {}),
      then: () => new Promise(() => {}),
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
        signOut: async () => ({ error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
        mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null }) },
      },
    },
  }
})

afterEach(() => { cleanup(); vi.useRealTimers() })

describe('start-up when Supabase is slow', () => {
  // Regression: the loading screen waited for the profile, about 6 s on a slow day.
  it('opens the app after 3 seconds, signed in, without waiting for the profile', async () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useAppData())
    await act(async () => { await vi.advanceTimersByTimeAsync(10) })
    expect(result.current.initializing).toBe(true)
    // Signed in straight away (the session lives on the device), so the site
    // can be drawn now; only the floating loader waits for the profile.
    expect(result.current.session?.user?.id).toBe('me')
    expect(result.current.authReady).toBe(true)

    await act(async () => { await vi.advanceTimersByTimeAsync(STARTUP_WAIT_MS) })
    expect(STARTUP_WAIT_MS).toBe(3000)
    expect(result.current.initializing).toBe(false)
    expect(result.current.session?.user?.id).toBe('me')
  })
})
