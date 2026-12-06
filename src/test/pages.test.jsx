// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FindBloodPage from '../pages/FindBloodPage.jsx'
import NotificationsPage from '../pages/NotificationsPage.jsx'
import DashboardPage from '../pages/DashboardPage.jsx'
import DonorDetailPage from '../pages/DonorDetailPage.jsx'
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

describe('Asking a donor directly', () => {
  const directory = [
    ...donors,
    { id: 'user-1', name: 'Asha K', blood_group: 'O+', city: 'Chennai', availability: 'Available', verified: false },
  ]

  it('opens the request dialog for that donor and gives focus back on close', async () => {
    const user = userEvent.setup()
    renderWithAuth(<FindBloodPage />, { auth: makeAuth({ donors: directory }), route: '/find-blood?group=A%2B' })
    const button = screen.getByRole('button', { name: 'Request Donor 2' })
    expect(button.textContent).toBe('Request')
    await user.click(button)
    const dialog = screen.getByRole('dialog', { name: 'Ask Donor 2 for blood' })
    // The patient group chosen on the page is the blood group needed.
    expect(within(dialog).getByLabelText('Blood group needed').value).toBe('A+')
    expect(within(dialog).getByLabelText('City').value).toBe('Chennai')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(button)
  })

  it('leaves your own entry out of the list and counts, and explains an open request', () => {
    const requests = [
      { id: 'r1', requester_id: 'user-1', donor_id: 'd1', status: 'ACCEPTED', created_at: '2026-11-24T10:00:00Z' },
      { id: 'r2', requester_id: 'user-1', donor_id: 'd2', status: 'DECLINED', created_at: '2026-11-23T10:00:00Z' },
    ]
    renderWithAuth(<FindBloodPage />, { auth: makeAuth({ donors: directory, requests }), route: '/find-blood' })
    // Regression: the signed-in member saw themself under "All available donors".
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).not.toContain('Asha K')
    expect(screen.queryByRole('button', { name: 'Request Asha K' })).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: /All available donors/ }).textContent).toContain(`(${donors.length})`)
    const asked = screen.getByRole('button', { name: 'Requested' })
    expect(asked.getAttribute('aria-disabled')).toBe('true')
    expect(document.getElementById(asked.getAttribute('aria-describedby')).textContent).toMatch(/already have an open request/)
    expect(screen.getByRole('link', { name: 'Open conversation' }).getAttribute('href')).toBe('/messages/d1')
    // A declined request does not block asking again.
    expect(screen.getByRole('button', { name: 'Request Donor 2' })).toBeTruthy()
  })

  it('replaces coordinator review with a direct request on the donor entry', async () => {
    const user = userEvent.setup()
    renderWithAuth(<DonorDetailPage />, { auth: makeAuth({ donors: directory }), route: '/donor/d2', path: '/donor/:id' })
    expect(screen.getByRole('heading', { name: 'Ask this donor for help' })).toBeTruthy()
    expect(screen.getByText(/Never pay or accept money for blood/)).toBeTruthy()
    expect(screen.queryByText(/coordinator/i)).toBeNull()
    // Nobody reviews donors since the person-to-person switch, so no review status is shown.
    expect(screen.queryByText(/Reviewed|Not yet reviewed/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Request' }))
    expect(screen.getByRole('dialog', { name: 'Ask Donor 2 for blood' })).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows no request section on your own donor entry', () => {
    renderWithAuth(<DonorDetailPage />, { auth: makeAuth({ donors: directory }), route: '/donor/user-1', path: '/donor/:id' })
    expect(screen.getByRole('heading', { level: 1, name: 'Asha K' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Request' })).toBeNull()
  })
})

describe('Notifications', () => {
  const requests = [
    { id: 'r1', requester_id: 'p1', donor_id: 'user-1', requester_name: 'Priya S', donor_name: 'Asha K', blood_group: 'O+', units: 1, hospital_name: 'City Hospital', city: 'Chennai', status: 'PENDING', created_at: '2026-11-24T10:00:00Z' },
    { id: 'r2', requester_id: 'user-1', donor_id: 'p2', requester_name: 'Asha K', donor_name: 'Ravi M', blood_group: 'A+', units: 2, hospital_name: 'Govt Hospital', city: 'Chennai', status: 'ACCEPTED', created_at: '2026-11-23T10:00:00Z' },
  ]
  const notifications = [
    { id: 'n1', kind: 'REQUEST', actor_id: 'p1', donation_request_id: 'r1', title: 'Priya S needs O+ blood', body: '1 unit(s) at City Hospital', status: 'unread', created_at: new Date().toISOString() },
    { id: 'n2', kind: 'ACCEPTED', actor_id: 'p2', donation_request_id: 'r2', title: 'Ravi M accepted your request', body: 'You can now chat.', status: 'read', created_at: '2026-11-24T08:00:00Z' },
    { id: 'n3', kind: 'MESSAGE', actor_id: 'p2', donation_request_id: 'r2', title: 'Ravi M', body: 'On my way', status: 'unread', created_at: '2026-11-24T09:00:00Z' },
    { id: 'n4', kind: 'GENERAL', actor_id: null, donation_request_id: null, title: 'Welcome to B Connect', body: 'Hello', status: 'read', created_at: '2026-11-01T08:00:00Z' },
  ]
  const rows = () => within(screen.getByRole('list')).getAllByRole('link')

  it('shows one row per person with the latest alert, a kind tag and an unread bubble', () => {
    renderWithAuth(<NotificationsPage />, { auth: makeAuth({ notifications, requests }) })
    const links = rows()
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/messages/p1', '/messages/p2', '/messages/general'])
    expect(links[0].textContent).toMatch(/Priya S/)
    expect(links[0].textContent).toMatch(/Asked you for O\+ blood/)
    expect(links[0].textContent).toMatch(/Request/)
    // Ravi's row: the message is the latest alert, one of the two alerts is unread.
    expect(links[1].textContent).toMatch(/Ravi M/)
    expect(links[1].textContent).toMatch(/On my way/)
    expect(within(links[1]).getByText('1 unread')).toBeTruthy()
    expect(within(links[2]).queryByText(/unread/)).toBeNull()
  })

  it('filters rows with the chips, which count people with unread alerts', async () => {
    const user = userEvent.setup()
    renderWithAuth(<NotificationsPage />, { auth: makeAuth({ notifications, requests }) })
    expect(screen.getByRole('button', { name: /^All\s*2 unread$/ }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: /^Requests\s*1 unread$/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Accepted$/ })).toBeTruthy()

    const messages = screen.getByRole('button', { name: /^Messages/ })
    await user.click(messages)
    expect(messages.getAttribute('aria-pressed')).toBe('true')
    expect(rows().map((link) => link.getAttribute('href'))).toEqual(['/messages/p2'])

    await user.click(screen.getByRole('button', { name: /^General/ }))
    expect(rows().map((link) => link.getAttribute('href'))).toEqual(['/messages/general'])

    await user.click(screen.getByRole('button', { name: /^Declined/ }))
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.getByText('No declined requests')).toBeTruthy()
  })

  it('marks all as read', async () => {
    const markRead = vi.fn().mockResolvedValue()
    const user = userEvent.setup()
    renderWithAuth(<NotificationsPage />, { auth: makeAuth({ notifications, requests, markRead }) })
    await user.click(screen.getByRole('button', { name: 'Mark all as read' }))
    expect(markRead).toHaveBeenCalledWith()
  })

  it('reports a failed update', async () => {
    const markRead = vi.fn().mockRejectedValue({ message: 'Failed to fetch' })
    const user = userEvent.setup()
    renderWithAuth(<NotificationsPage />, { auth: makeAuth({ notifications, requests, markRead }) })
    await user.click(screen.getByRole('button', { name: 'Mark all as read' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/offline/i)
  })

  it('shows an empty state when there is nothing yet', () => {
    renderWithAuth(<NotificationsPage />, { auth: makeAuth() })
    expect(screen.getByText('All caught up')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Mark all as read' })).toBeNull()
  })
})

describe('Requests and shell', () => {
  it('splits the dashboard into requests I sent and requests for me', () => {
    const requests = [
      { id: 'r1', requester_id: 'user-1', donor_id: 'p2', requester_name: 'Asha', donor_name: 'Ravi M', blood_group: 'A+', units: 2, hospital_name: 'City Hospital', city: 'Chennai', needed_by: '2026-11-28T10:00:00Z', status: 'ACCEPTED', created_at: '2026-11-24T10:00:00Z' },
      { id: 'r2', requester_id: 'p1', donor_id: 'user-1', requester_name: 'Priya S', donor_name: 'Asha', blood_group: 'O+', units: 1, hospital_name: 'Govt Hospital', city: 'Madurai', needed_by: '2026-11-27T10:00:00Z', status: 'PENDING', created_at: '2026-11-24T11:00:00Z' },
    ]
    renderWithAuth(<DashboardPage />, { auth: makeAuth({ requests }) })
    expect(screen.getByRole('link', { name: /Request blood\s*Ask donors directly/ })).toBeTruthy()

    const mine = screen.getByRole('region', { name: 'Requests I sent' })
    expect(within(mine).getByRole('heading', { name: 'Ravi M' })).toBeTruthy()
    expect(within(mine).getByText('A+ · 2 units')).toBeTruthy()
    expect(within(mine).getByText('City Hospital, Chennai')).toBeTruthy()
    expect(within(mine).getByText(/^Needed by /)).toBeTruthy()
    expect(within(mine).getByText('Accepted')).toBeTruthy()
    expect(within(mine).getByRole('link', { name: 'Open conversation with Ravi M' }).getAttribute('href')).toBe('/messages/p2')
    expect(within(mine).queryByRole('link', { name: /^Answer/ })).toBeNull()

    const forMe = screen.getByRole('region', { name: 'Requests for me' })
    expect(within(forMe).getByRole('heading', { name: 'Priya S' })).toBeTruthy()
    expect(within(forMe).getByText('Waiting')).toBeTruthy()
    expect(within(forMe).getByRole('link', { name: 'Answer Priya S' }).getAttribute('href')).toBe('/messages/p1')
  })

  it('shows empty states for both request lists and a retryable error', async () => {
    renderWithAuth(<DashboardPage />, { auth: makeAuth() })
    expect(screen.getByText('You have not asked anyone yet.')).toBeTruthy()
    expect(screen.getByText(/No one has asked you yet/)).toBeTruthy()
    cleanup()

    const refreshData = vi.fn()
    const user = userEvent.setup()
    renderWithAuth(<DashboardPage />, {
      auth: makeAuth({ refreshData, dataStatus: { donors: { loading: false, error: '' }, requests: { loading: false, error: 'Your requests could not be loaded.' }, notifications: { loading: false, error: '' } } }),
    })
    expect(screen.getByRole('alert').textContent).toMatch(/could not be loaded/)
    expect(screen.queryByRole('region', { name: 'Requests I sent' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(refreshData).toHaveBeenCalled()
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

  it('needs a real session: a profile left in memory after sign-out is not a sign-in', () => {
    renderWithAuth(<ProtectedRoute><p>secret</p></ProtectedRoute>, { auth: makeAuth({ session: null, user: null }), route: '/profile' })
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
