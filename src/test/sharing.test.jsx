// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SharingSettings from '../components/SharingSettings.jsx'
import { makeAuth, renderWithAuth } from './renderWithAuth.jsx'

const db = vi.hoisted(() => ({ calls: [], blocked: [], updateError: null, rpcError: null }))
vi.mock('../lib/supabaseClient.js', () => {
  const from = (table) => {
    const chain = {
      select: (columns) => { db.calls.push(['select', table, columns]); return chain },
      update: (values) => { db.calls.push(['update', table, values]); return chain },
      eq: (column, value) => { db.calls.push(['eq', table, column, value]); return chain },
      order: async () => ({ data: db.blocked, error: null }),
      single: async () => (db.updateError
        ? { data: null, error: db.updateError }
        : { data: { id: 'user-1', full_name: 'Asha K', share_address: db.calls.find((c) => c[0] === 'update')[2].share_address }, error: null }),
    }
    return chain
  }
  return {
    isSupabaseConfigured: true,
    supabase: {
      from,
      rpc: async (name, args) => { db.calls.push(['rpc', name, args]); return { data: null, error: db.rpcError } },
    },
  }
})

beforeEach(() => { db.calls = []; db.blocked = []; db.updateError = null; db.rpcError = null })
afterEach(cleanup)

describe('Contact sharing settings', () => {
  it('turns address sharing on and keeps the saved profile', async () => {
    const user = userEvent.setup()
    const setProfile = vi.fn()
    renderWithAuth(<SharingSettings />, { auth: makeAuth({ setProfile }), route: '/settings' })
    const toggle = screen.getByRole('switch', { name: 'Also share my address' })
    expect(toggle.getAttribute('aria-checked')).toBe('false')

    await user.click(toggle)
    expect(db.calls).toContainEqual(['update', 'profiles', { share_address: true }])
    expect(db.calls).toContainEqual(['eq', 'profiles', 'id', 'user-1'])
    expect(db.calls.find((c) => c[0] === 'select' && c[1] === 'profiles')[2]).toMatch(/share_address/)
    expect(setProfile).toHaveBeenCalledWith(expect.objectContaining({ share_address: true }))
    expect((await screen.findByRole('status')).textContent).toMatch(/address will be shared/)
  })

  it('shows the switch as on when the profile already shares the address, and reports a failed save', async () => {
    const user = userEvent.setup()
    const setProfile = vi.fn()
    db.updateError = { message: 'Failed to fetch' }
    const auth = makeAuth({ setProfile })
    auth.profile = { ...auth.profile, share_address: true }
    renderWithAuth(<SharingSettings />, { auth, route: '/settings' })
    const toggle = screen.getByRole('switch', { name: 'Also share my address' })
    expect(toggle.getAttribute('aria-checked')).toBe('true')

    await user.click(toggle)
    expect(db.calls).toContainEqual(['update', 'profiles', { share_address: false }])
    expect(setProfile).not.toHaveBeenCalled()
    expect((await screen.findByRole('alert')).textContent).toMatch(/offline/)
  })

  it('says when nobody is blocked', async () => {
    renderWithAuth(<SharingSettings />, { route: '/settings' })
    expect(await screen.findByText('You have not blocked anyone.')).toBeTruthy()
  })

  it('lists blocked people by a short label and unblocks them', async () => {
    const user = userEvent.setup()
    db.blocked = [{ blocked_id: '1a2b3c4d-0000-4000-8000-000000000001', created_at: '2026-11-20T10:00:00Z' }]
    renderWithAuth(<SharingSettings />, { route: '/settings' })
    expect(await screen.findByText('Member 1a2b3c4d')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Unblock Member 1a2b3c4d' }))
    expect(db.calls).toContainEqual(['rpc', 'set_user_block', { p_user_id: '1a2b3c4d-0000-4000-8000-000000000001', p_block: false }])
    expect(await screen.findByText('You have not blocked anyone.')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toMatch(/Unblocked/)
  })

  it('keeps the person in the list and explains a failed unblock', async () => {
    const user = userEvent.setup()
    db.blocked = [{ blocked_id: '9f8e7d6c-0000-4000-8000-000000000002', created_at: '2026-11-20T10:00:00Z' }]
    db.rpcError = { message: 'Failed to fetch' }
    renderWithAuth(<SharingSettings />, { route: '/settings' })
    await user.click(await screen.findByRole('button', { name: 'Unblock Member 9f8e7d6c' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/offline/)
    expect(screen.getByText('Member 9f8e7d6c')).toBeTruthy()
  })
})
