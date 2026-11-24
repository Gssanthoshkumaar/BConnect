// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FindBloodPage from '../pages/FindBloodPage.jsx'
import NotificationsPage from '../pages/NotificationsPage.jsx'
import DashboardPage from '../pages/DashboardPage.jsx'
import PageShell from '../components/PageShell.jsx'
import ProtectedRoute from '../components/ProtectedRoute.jsx'
import LoginPage from '../pages/LoginPage.jsx'
import { makeAuth, renderWithAuth } from './renderWithAuth.jsx'
import { supabase } from '../lib/supabaseClient.js'
import * as providers from '../lib/authProviders.js'

vi.mock('../lib/supabaseClient.js', () => ({ isSupabaseConfigured: true, supabase: {} }))
vi.mock('../lib/authProviders.js', () => ({ isGoogleSignInEnabled: vi.fn().mockResolvedValue(false) }))

afterEach(cleanup)

const donors = [
  { id: 'd1', name: 'Donor 1', blood_group: 'O-', city: 'Chennai', availability: 'Available', verified: false },
  { id: 'd2', name: 'Donor 2', blood_group: 'A+', city: 'Chennai', availability: 'Available', verified: true },
  { id: 'd3', name: 'Donor 3', blood_group: 'B+', city: 'Chennai', availability: 'Available', verified: true },
  { id: 'd4', name: 'Donor 4', blood_group: 'A-', city: 'Madurai', availability: 'Available', verified: false },
]

describe('Find Blood', () => {
  it('renders a large directory in pages of 60 with Show more', async () => {
    const user = userEvent.setup()
    const many = Array.from({ length: 70 }, (_, i) => ({ id: `d${i}`, name: `Donor ${i}`, blood_group: 'O+', city: 'Chennai', availability: 'Available', verified: false, donation_count: 0 }))
    renderWithAuth(<FindBloodPage />, { auth: makeAuth({ donors: many }), route: '/find-blood' })
    expect(screen.getAllByRole('link', { name: 'View entry' })).toHaveLength(60)
    expect(screen.getByRole('heading', { name: /All available donors/ }).textContent).toMatch(/70/)
    await user.click(screen.getByRole('button', { name: /Show more \(10 left\)/ }))
    expect(screen.getAllByRole('link', { name: 'View entry' })).toHaveLength(70)
    expect(screen.queryByRole('button', { name: /Show more/ })).toBeNull()
  })

  it('applies the blood group from the home-page search and shows only compatible donors', () => {
    renderWithAuth(<FindBloodPage />, { auth: makeAuth({ donors }), route: '/find-blood?group=A%2B' })
    const names = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(names.sort()).toEqual(['Donor 1', 'Donor 2', 'Donor 4'])
    expect(screen.queryByText(/km away/i)).toBeNull()
    expect(screen.queryByText(/available later/i)).toBeNull()
  })

  it('shows one row of patient groups with how many donors can help each', async () => {
    const user = userEvent.setup()
    renderWithAuth(<FindBloodPage />, { auth: makeAuth({ donors }), route: '/find-blood' })
    expect(screen.getByRole('heading', { name: /all available donors/i })).toBeTruthy()
    expect(screen.getAllByRole('radiogroup')).toHaveLength(1)
    expect(screen.getByRole('radio', { name: /^Any\s*4 donors/ })).toBeTruthy()
    // An A+ patient can receive from O-, A+ and A- donors: 3 of the 4 listed.
    const aPlus = screen.getByRole('radio', { name: /^A\+\s*3 can help/ })
    expect(screen.getByRole('radio', { name: /^O-\s*1 can help/ })).toBeTruthy()
    expect(screen.getByRole('radio', { name: /^AB\+\s*4 can help/ })).toBeTruthy()
    await user.click(aPlus)
    expect(aPlus.getAttribute('aria-checked')).toBe('true')
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent).sort()).toEqual(['Donor 1', 'Donor 2', 'Donor 4'])
  })

  it('filters by city', () => {
    renderWithAuth(<FindBloodPage />, { auth: makeAuth({ donors }), route: '/find-blood?group=A%2B&city=madurai' })
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Donor 4'])
  })

  it('shows a retryable error instead of an empty directory when loading fails', async () => {
    const refreshData = vi.fn()
    const user = userEvent.setup()
    renderWithAuth(<FindBloodPage />, {
      auth: makeAuth({ donors: [], refreshData, dataStatus: { donors: { loading: false, error: 'The donor directory could not be loaded.' }, requests: { loading: false, error: '' }, notifications: { loading: false, error: '' } } }),
      route: '/find-blood',
    })
    expect(screen.getByRole('alert').textContent).toMatch(/could not be loaded/)
    expect(screen.queryByText(/no available donors/i)).toBeNull()
    await user.click(screen.getByRole('button', { name: /retry/i }))
    expect(refreshData).toHaveBeenCalled()
  })
})

describe('Notifications', () => {
  const notifications = [
    { id: 'n1', title: 'Request reviewed', body: 'Your request was reviewed.', status: 'unread', created_at: new Date().toISOString() },
    { id: 'n2', title: 'Older', body: 'Read already.', status: 'read', created_at: '2026-01-01T00:00:00Z' },
  ]

  it('marks a single notification and all notifications as read', async () => {
    const markRead = vi.fn().mockResolvedValue()
    const user = userEvent.setup()
    renderWithAuth(<NotificationsPage />, { auth: makeAuth({ notifications, markRead }) })
    await user.click(screen.getByRole('button', { name: 'Mark as read' }))
    expect(markRead).toHaveBeenLastCalledWith(['n1'])
    await user.click(screen.getByRole('button', { name: /mark all as read/i }))
    expect(markRead).toHaveBeenLastCalledWith(undefined)
    expect(screen.queryByText('Recent')).toBeNull()
  })

  it('reports a failed update', async () => {
    const markRead = vi.fn().mockRejectedValue({ message: 'Failed to fetch' })
    const user = userEvent.setup()
    renderWithAuth(<NotificationsPage />, { auth: makeAuth({ notifications, markRead }) })
    await user.click(screen.getByRole('button', { name: 'Mark as read' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/offline/i)
  })
})

describe('Requests and shell', () => {
  it('lists requests with status and the typed deadline on the dashboard', () => {
    const requests = [{ id: 'r1', blood_group: 'O+', units: 2, hospital_name: 'City Hospital', city: 'Chennai', emergency_level: 'HIGH', status: 'REVIEWED', created_at: '2026-11-20T10:00:00Z', required_by: '2026-11-25T10:00:00Z' }]
    renderWithAuth(<DashboardPage />, { auth: makeAuth({ requests }) })
    expect(screen.getByRole('heading', { name: 'My requests' })).toBeTruthy()
    expect(screen.getByText(/required by/i)).toBeTruthy()
    expect(screen.getByLabelText(/request status: reviewed by the partner/i)).toBeTruthy()
  })

  it('shows a persistent unread count and marks the active page', () => {
    const notifications = [{ id: 'a', status: 'unread' }, { id: 'b', status: 'unread' }, { id: 'c', status: 'read' }]
    renderWithAuth(<PageShell><p>content</p></PageShell>, { auth: makeAuth({ notifications }), route: '/find-blood' })
    expect(screen.getByRole('link', { name: 'Notifications, 2 unread' })).toBeTruthy()
    const mainNav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(mainNav).getByRole('link', { name: 'Find blood' }).getAttribute('aria-current')).toBe('page')
    expect(screen.queryByLabelText(/language/i)).toBeNull()
    // The main navigation stays short: requests live in the dashboard and help in the account menu.
    const labels = within(mainNav).getAllByRole('link').map((link) => link.textContent)
    expect(labels).toEqual(['Home', 'Find blood', 'Request blood', 'Dashboard'])
  })

  it('redirects signed-out visitors to login', () => {
    renderWithAuth(<ProtectedRoute><p>secret</p></ProtectedRoute>, { auth: makeAuth({ session: null, user: null, profile: null }), route: '/requests' })
    expect(screen.getByText('Login page')).toBeTruthy()
    expect(screen.queryByText('secret')).toBeNull()
  })
})

describe('Login', () => {
  const signedOut = () => makeAuth({ session: null, user: null, profile: null })

  it('shows the card layout with Google, Sign up, Terms and Privacy', () => {
    renderWithAuth(<LoginPage />, { auth: signedOut(), route: '/sign-in' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Where Every Drop\s*Finds Its Way/)
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy()
    expect(screen.getByLabelText('Email address')).toBeTruthy()
    expect(screen.getByLabelText('Password')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Sign up' }).getAttribute('href')).toBe('/register')
    expect(screen.getByRole('link', { name: 'Terms of Use' }).getAttribute('href')).toBe('/terms')
    expect(screen.getByRole('link', { name: 'Privacy Policy' }).getAttribute('href')).toBe('/privacy')
    expect(screen.getByRole('link', { name: 'Forgot password?' }).getAttribute('href')).toBe('/forgot-password')
  })

  it('explains, instead of failing, when Google sign-in is switched off', async () => {
    const user = userEvent.setup()
    providers.isGoogleSignInEnabled.mockResolvedValue(false)
    supabase.auth = { signInWithOAuth: vi.fn() }
    renderWithAuth(<LoginPage />, { auth: signedOut(), route: '/sign-in' })
    await user.click(screen.getByRole('button', { name: /continue with google/i }))
    expect((await screen.findByRole('status')).textContent).toMatch(/not switched on/i)
    expect(supabase.auth.signInWithOAuth).not.toHaveBeenCalled()
  })

  it('starts Google sign-in when the provider is on', async () => {
    const user = userEvent.setup()
    providers.isGoogleSignInEnabled.mockResolvedValue(true)
    supabase.auth = { signInWithOAuth: vi.fn().mockResolvedValue({ error: null }) }
    renderWithAuth(<LoginPage />, { auth: signedOut(), route: '/sign-in' })
    await user.click(screen.getByRole('button', { name: /continue with google/i }))
    expect(supabase.auth.signInWithOAuth).toHaveBeenCalledWith(expect.objectContaining({ provider: 'google' }))
  })

  it('marks the empty field and says what is missing', async () => {
    const user = userEvent.setup()
    renderWithAuth(<LoginPage />, { auth: signedOut(), route: '/sign-in' })
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(screen.getByRole('alert').textContent).toBe('Enter your email address.')
    expect(screen.getByLabelText('Email address').getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(screen.getByLabelText('Email address'))
  })

  it('renders the responsive pointillist art picture and ambient background', () => {
    const { container } = renderWithAuth(<LoginPage />, { auth: signedOut(), route: '/sign-in' })
    const picture = container.querySelector('picture')
    expect(picture).toBeTruthy()
    const sources = picture.querySelectorAll('source')
    expect(sources.length).toBe(3)

    // Desktop AVIF source
    expect(sources[0].getAttribute('media')).toBe('(min-width: 768px)')
    expect(sources[0].getAttribute('type')).toBe('image/avif')
    expect(sources[0].getAttribute('srcset')).toMatch(/login-560w.*1x,\s*.*login-1120w.*2x/)

    // Desktop WebP source
    expect(sources[1].getAttribute('media')).toBe('(min-width: 768px)')
    expect(sources[1].getAttribute('type')).toBe('image/webp')
    expect(sources[1].getAttribute('srcset')).toMatch(/login-560w.*1x,\s*.*login-1120w.*2x/)

    // Mobile zero-download guard source
    expect(sources[2].getAttribute('media')).toBe('(max-width: 767px)')
    expect(sources[2].getAttribute('srcset')).toMatch(/^data:image\/gif;base64/)

    // Fallback img
    const img = picture.querySelector('img')
    expect(img).toBeTruthy()
    expect(img.getAttribute('alt')).toBe('')
    expect(img.getAttribute('aria-hidden')).toBe('true')
    expect(img.getAttribute('width')).toBe('560')
    expect(img.getAttribute('height')).toBe('700')
    expect(img.getAttribute('decoding')).toBe('async')
    expect(img.getAttribute('fetchpriority')).toBe('high')

    // Background: a soft neutral blend, never a blurred copy of the artwork.
    const bgContainer = container.querySelector('.fixed.inset-0[aria-hidden="true"]')
    expect(bgContainer).toBeTruthy()
    expect(bgContainer.querySelector('img')).toBeNull()
    expect(bgContainer.className).toContain('radial-gradient')
  })
})
