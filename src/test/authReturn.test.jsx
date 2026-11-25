// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import LoginPage from '../pages/LoginPage.jsx'
import { LINK_EXPIRED, SIGN_IN_FAILED, captureAuthReturnError, readAuthReturnError, takeAuthReturnError } from '../lib/authReturn.js'
import { makeAuth, renderWithAuth } from './renderWithAuth.jsx'

vi.mock('../lib/supabaseClient.js', () => ({ isSupabaseConfigured: true, supabase: {} }))
vi.mock('../lib/authProviders.js', () => ({ isGoogleSignInEnabled: vi.fn().mockResolvedValue(false) }))

afterEach(() => {
  cleanup()
  takeAuthReturnError()
})

const fakeWindow = (search, hash = '') => ({
  location: { search, hash },
  history: { state: null, replaceState: vi.fn() },
})

describe('coming back from a failed sign-in', () => {
  it('recognises Supabase auth errors in the query or the hash', () => {
    expect(readAuthReturnError({ search: '?error=server_error&error_code=unexpected_failure&error_description=Unable+to+exchange+external+code', hash: '' })).toBe(SIGN_IN_FAILED)
    expect(readAuthReturnError({ search: '', hash: '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid' })).toBe(LINK_EXPIRED)
    // A normal sign-in return or an unrelated ?error= is not touched.
    expect(readAuthReturnError({ search: '', hash: '#access_token=abc&refresh_token=def' })).toBeNull()
    expect(readAuthReturnError({ search: '?error=1', hash: '' })).toBeNull()
  })

  // Regression: a failed Google sign-in left the visitor on a page with no message.
  it('moves the visitor to the login page and says sign-in did not finish', () => {
    const win = fakeWindow('?error=server_error&error_code=unexpected_failure&error_description=Unable+to+exchange+external+code')
    captureAuthReturnError(win)
    expect(win.history.replaceState).toHaveBeenCalledWith(null, '', '/login')

    renderWithAuth(<LoginPage />, { auth: makeAuth({ session: null, profile: null, user: null }), route: '/sign-in' })
    expect(screen.getByRole('alert').textContent).toBe(SIGN_IN_FAILED)
  })

  it('shows the message only once', () => {
    captureAuthReturnError(fakeWindow('', '#error=server_error&error_description=x'))
    expect(takeAuthReturnError()).toBe(SIGN_IN_FAILED)
    expect(takeAuthReturnError()).toBeNull()
  })
})
