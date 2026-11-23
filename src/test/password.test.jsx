// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ForgotPasswordPage from '../pages/ForgotPasswordPage.jsx'
import ResetPasswordPage from '../pages/ResetPasswordPage.jsx'
import { makeAuth, renderWithAuth } from './renderWithAuth.jsx'

// Preview mode (no Supabase): both forms work without any network call.
vi.mock('../lib/supabaseClient.js', () => ({
  isSupabaseConfigured: false,
  supabase: {},
  isPasswordRecovery: () => false,
  endPasswordRecovery: () => {},
}))

afterEach(cleanup)
const signedOut = () => makeAuth({ session: null, user: null, profile: null })

describe('Forgot password', () => {
  it('uses the sign-in card with links back to login and sign up', () => {
    renderWithAuth(<ForgotPasswordPage />, { auth: signedOut(), route: '/forgot-password' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Let.s Get You\s*Back In/)
    expect(screen.getByRole('button', { name: /back to login/i })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe('/login')
    expect(screen.getByRole('link', { name: 'Sign up' }).getAttribute('href')).toBe('/register')
    expect(screen.getByRole('link', { name: 'Privacy Policy' }).getAttribute('href')).toBe('/privacy')
  })

  it('marks and focuses an invalid email, then confirms a valid one', async () => {
    const user = userEvent.setup()
    renderWithAuth(<ForgotPasswordPage />, { auth: signedOut(), route: '/forgot-password' })
    const email = screen.getByLabelText('Email address')
    await user.type(email, 'not-an-email')
    await user.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(screen.getByRole('alert').textContent).toBe('Enter a valid email address.')
    expect(email.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(email)

    await user.clear(email)
    await user.type(email, 'asha@example.com')
    expect(email.getAttribute('aria-invalid')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect((await screen.findByRole('status')).textContent).toMatch(/no email was sent/i)
  })
})

describe('Reset password', () => {
  it('checks length, then that both passwords match, focusing the field to fix', async () => {
    const user = userEvent.setup()
    renderWithAuth(<ResetPasswordPage />, { auth: signedOut(), route: '/reset-password' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Choose a New\s*Password/)
    const next = screen.getByLabelText('New password')
    const confirm = screen.getByLabelText('Confirm new password')

    await user.type(next, 'short')
    await user.click(screen.getByRole('button', { name: 'Save new password' }))
    expect(screen.getByRole('alert').textContent).toMatch(/at least 8 characters/i)
    expect(document.activeElement).toBe(next)

    await user.clear(next)
    await user.type(next, 'longenough')
    await user.type(confirm, 'different1')
    await user.click(screen.getByRole('button', { name: 'Save new password' }))
    expect(screen.getByRole('alert').textContent).toBe('Passwords do not match.')
    expect(confirm.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(confirm)

    // One toggle shows both passwords.
    await user.click(screen.getByRole('button', { name: 'Show passwords' }))
    expect(next.getAttribute('type')).toBe('text')
    expect(confirm.getAttribute('type')).toBe('text')
  })
})
