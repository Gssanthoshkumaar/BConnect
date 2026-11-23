// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import ResetPasswordPage from '../pages/ResetPasswordPage.jsx'
import { makeAuth, renderWithAuth } from './renderWithAuth.jsx'

// A configured project: the reset form must open only from a real recovery link.
const state = vi.hoisted(() => ({ recovery: false }))
vi.mock('../lib/supabaseClient.js', () => ({
  isSupabaseConfigured: true,
  isPasswordRecovery: () => state.recovery,
  endPasswordRecovery: () => {},
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}))

afterEach(cleanup)
const render = () => renderWithAuth(<ResetPasswordPage />, { auth: makeAuth({ session: null, user: null, profile: null }), route: '/reset-password' })

describe('Reset password link', () => {
  it('refuses an ordinary signed-in session and offers a new link', async () => {
    state.recovery = false
    render()
    // First "Checking your reset link…", then the verdict.
    expect(await screen.findByText(/missing or has expired/i)).toBeTruthy()
    expect(screen.queryByText(/Checking your reset link/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Request a new link' }).getAttribute('href')).toBe('/forgot-password')
    expect(screen.queryByLabelText('New password')).toBeNull()
  })

  it('opens the form for a real recovery link', async () => {
    state.recovery = true
    render()
    expect(await screen.findByLabelText('New password')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Request a new link' })).toBeNull()
  })
})
