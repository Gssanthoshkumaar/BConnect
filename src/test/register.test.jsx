// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import RegisterPage from '../pages/RegisterPage.jsx'
import { makeAuth, renderWithAuth } from './renderWithAuth.jsx'

vi.mock('../lib/supabaseClient.js', () => ({ isSupabaseConfigured: false, supabase: {} }))

afterEach(cleanup)

async function completeAccountStep(user) {
  await user.type(screen.getByLabelText('Full name'), 'Asha K')
  await user.type(screen.getByLabelText('Email address'), 'asha@example.com')
  await user.type(screen.getByLabelText('Phone number'), '+919876543210')
  await user.type(screen.getByLabelText('Password'), 'longenough')
  await user.type(screen.getByLabelText('Confirm password'), 'longenough')
  await user.click(screen.getByRole('button', { name: /next/i }))
}

describe('registration', () => {
  it('uses the login card layout with Google, Log in, Terms and Privacy', async () => {
    const user = userEvent.setup()
    renderWithAuth(<RegisterPage />, { auth: makeAuth({ session: null, user: null, profile: null }), route: '/register' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Become a Lifesaver')
    expect(screen.getByText('Step 1 of 4')).toBeTruthy()
    expect(screen.getByRole('button', { name: /sign up with google/i })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe('/login')
    expect(screen.getByRole('link', { name: 'Terms of Use' }).getAttribute('href')).toBe('/terms')
    expect(screen.getByRole('link', { name: 'Privacy Policy' }).getAttribute('href')).toBe('/privacy')

    // On later steps, the top Back button returns to the previous step.
    await completeAccountStep(user)
    expect(screen.getByRole('heading', { name: 'Donor details' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /sign up with google/i })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('heading', { name: 'Create account', level: 2 })).toBeTruthy()
    expect(screen.getByLabelText('Full name').value).toBe('Asha K')
  })

  it('marks and focuses the field an error refers to', async () => {
    const user = userEvent.setup()
    renderWithAuth(<RegisterPage />, { auth: makeAuth({ session: null, user: null, profile: null }), route: '/register' })
    await user.type(screen.getByLabelText('Full name'), 'Asha K')
    await user.click(screen.getByRole('button', { name: /next/i }))
    const email = screen.getByLabelText('Email address')
    expect(email.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(email)
    await user.type(email, 'a')
    expect(email.getAttribute('aria-invalid')).toBeNull()
  })

  it('sends someone who is already signed in to the dashboard', async () => {
    renderWithAuth(<RegisterPage />, { auth: makeAuth(), route: '/register' })
    expect(await screen.findByText('Dashboard page')).toBeTruthy()
  })

  it('starts with no blood group selected and blocks progress until one is chosen', async () => {
    const user = userEvent.setup()
    renderWithAuth(<RegisterPage />, { auth: makeAuth({ session: null, user: null, profile: null }), route: '/register' })
    await completeAccountStep(user)

    expect(screen.getByRole('heading', { name: 'Donor details' })).toBeTruthy()
    expect(screen.getByLabelText('Blood group').value).toBe('')
    // No Rh-factor dropdown exists any more, so "O" + "+" can never become "O++".
    expect(screen.queryByLabelText(/rh factor/i)).toBeNull()

    await user.type(screen.getByLabelText('Date of birth'), '1990-05-01')
    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(screen.getByRole('alert').textContent).toMatch(/blood group/i)
    expect(screen.getByRole('heading', { name: 'Donor details' })).toBeTruthy()
  })

  it('submits a valid blood group and keeps directory listing opt-in', async () => {
    const user = userEvent.setup()
    const setProfile = vi.fn()
    renderWithAuth(<RegisterPage />, { auth: makeAuth({ session: null, user: null, profile: null, setProfile }), route: '/register' })
    await completeAccountStep(user)

    await user.type(screen.getByLabelText('Date of birth'), '1990-05-01')
    await user.selectOptions(screen.getByLabelText('Blood group'), 'O+')
    await user.click(screen.getByRole('button', { name: /next/i }))

    await user.selectOptions(screen.getByLabelText('State'), 'Tamil Nadu')
    await user.selectOptions(screen.getByLabelText('City'), 'Chennai')
    await user.click(screen.getByRole('button', { name: /next/i }))

    expect(screen.getByRole('heading', { name: 'Review and consent' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /create account/i }))
    expect(screen.getByRole('alert').textContent).toMatch(/pilot terms/i)

    await user.click(screen.getByRole('checkbox', { name: /pilot terms/i }))
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(setProfile).toHaveBeenCalledTimes(1)
    const saved = setProfile.mock.calls[0][0]
    expect(saved.blood_group).toBe('O+')
    expect(saved.availability).toBe('Unavailable')
    expect(saved.city).toBe('Chennai')
    expect(screen.getByText('Dashboard page')).toBeTruthy()
  })

  it('does not offer the non-functional photo upload', () => {
    renderWithAuth(<RegisterPage />, { auth: makeAuth({ session: null, user: null, profile: null }), route: '/register' })
    expect(screen.queryByText(/upload your photo/i)).toBeNull()
  })
})
