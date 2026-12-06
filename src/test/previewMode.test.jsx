// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, screen } from '@testing-library/react'
import ProtectedRoute from '../components/ProtectedRoute.jsx'
import { useAppData } from '../lib/useAppData.js'
import { makeAuth, renderWithAuth } from './renderWithAuth.jsx'

// Preview mode: no Supabase project, so there is never a session. The profile
// written by the preview sign-in and sign-up forms stands in for one.
vi.mock('../lib/supabaseClient.js', () => ({
  isSupabaseConfigured: false,
  supabase: { auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) } },
}))

afterEach(cleanup)

describe('preview mode', () => {
  it('lets a preview profile without a session open signed-in pages', () => {
    renderWithAuth(<ProtectedRoute><p>secret</p></ProtectedRoute>, { auth: makeAuth({ session: null, user: null }), route: '/profile' })
    expect(screen.getByText('secret')).toBeTruthy()
  })

  it('still sends a visitor with no profile to sign in', () => {
    renderWithAuth(<ProtectedRoute><p>secret</p></ProtectedRoute>, { auth: makeAuth({ session: null, user: null, profile: null }), route: '/profile' })
    expect(screen.getByText('Login page')).toBeTruthy()
  })

  it('accepts the preview profile from the sign-in form', () => {
    const { result } = renderHook(() => useAppData())
    act(() => { result.current.setProfile({ id: 'preview-1', full_name: 'Preview user' }) })
    expect(result.current.profile).toMatchObject({ id: 'preview-1' })
  })
})
