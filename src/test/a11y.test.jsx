// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, screen } from '@testing-library/react'
import axe from 'axe-core'
import PageShell from '../components/PageShell.jsx'
import HomePage from '../pages/HomePage.jsx'
import FindBloodPage from '../pages/FindBloodPage.jsx'
import RequestBloodPage from '../pages/RequestBloodPage.jsx'
import ProfilePage from '../pages/ProfilePage.jsx'
import NotificationsPage from '../pages/NotificationsPage.jsx'
import ConversationPage from '../pages/ConversationPage.jsx'
import LoginPage from '../pages/LoginPage.jsx'
import RegisterPage from '../pages/RegisterPage.jsx'
import ForgotPasswordPage from '../pages/ForgotPasswordPage.jsx'
import ResetPasswordPage from '../pages/ResetPasswordPage.jsx'
import SettingsPage from '../pages/SettingsPage.jsx'
import LegalPage from '../pages/LegalPage.jsx'
import LocationPermissionModal from '../components/LocationPermissionModal.jsx'
import TwoStepPrompt from '../components/TwoStepPrompt.jsx'
import RequestDonorDialog from '../components/RequestDonorDialog.jsx'
import DashboardPage from '../pages/DashboardPage.jsx'
import CompleteProfilePage from '../pages/CompleteProfilePage.jsx'
import DonorDetailPage from '../pages/DonorDetailPage.jsx'
import NotFoundPage from '../pages/NotFoundPage.jsx'
import { makeAuth, renderWithAuth } from './renderWithAuth.jsx'

vi.mock('../lib/supabaseClient.js', () => ({ isSupabaseConfigured: false, supabase: {} }))

afterEach(cleanup)

async function violations(container) {
  // jsdom cannot compute layout, so colour contrast is checked in the browser instead.
  const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}

const donors = [{ id: 'd1', name: 'Donor 1a2b', blood_group: 'O-', city: 'Chennai', availability: 'Available', verified: true }]
const notifications = [{ id: 'n1', title: 'Update', body: 'Reviewed', status: 'unread', created_at: new Date().toISOString() }]

const cases = [
  ['home', <PageShell key="h"><HomePage /></PageShell>, '/'],
  ['find blood', <PageShell key="f"><FindBloodPage /></PageShell>, '/find-blood?group=A%2B'],
  ['request form', <PageShell key="r"><RequestBloodPage /></PageShell>, '/request-blood'],
  // /dashboard itself is a placeholder route in renderWithAuth.
  ['dashboard', <PageShell key="d"><DashboardPage /></PageShell>, '/my-dashboard'],
  ['profile', <PageShell key="p"><ProfilePage /></PageShell>, '/profile'],
  ['notifications', <PageShell key="n"><NotificationsPage /></PageShell>, '/notifications'],
  ['settings', <PageShell key="s"><SettingsPage /></PageShell>, '/settings'],
  ['safety', <PageShell key="l"><LegalPage /></PageShell>, '/safety'],
  ['privacy', <PageShell key="pv"><LegalPage /></PageShell>, '/privacy'],
  ['terms', <PageShell key="tm"><LegalPage /></PageShell>, '/terms'],
  ['page not found', <PageShell key="nf"><NotFoundPage /></PageShell>, '/no-such-page'],
  // Signed-in users are redirected away from these, so they are checked signed out.
  // (/login itself is a placeholder route in renderWithAuth, so use another path.)
  ['login', <LoginPage key="lg" />, '/sign-in', 'signed-out'],
  ['register', <RegisterPage key="rg" />, '/register', 'signed-out'],
  ['forgot password', <ForgotPasswordPage key="fp" />, '/forgot-password', 'signed-out'],
  ['reset password', <ResetPasswordPage key="rp" />, '/reset-password', 'signed-out'],
  ['two-step code', <TwoStepPrompt key="ts" />, '/verify'],
]

describe('accessibility (axe-core)', () => {
  it.each(cases)('%s page has no detectable violations', async (_name, ui, route, state) => {
    const auth = state === 'signed-out'
      ? makeAuth({ session: null, user: null, profile: null })
      : makeAuth({ donors, notifications })
    const { container } = renderWithAuth(ui, { auth, route })
    // Make sure the page itself rendered, not a redirect target.
    expect(container.querySelector('h1')).not.toBeNull()
    expect(await violations(container)).toEqual([])
  })

  it.each([
    ['a donor answering a request', 'p1', [{ id: 'r1', requester_id: 'p1', donor_id: 'user-1', requester_name: 'Priya S', blood_group: 'O+', units: 1, hospital_name: 'City Hospital', city: 'Chennai', status: 'PENDING', created_at: '2026-11-24T10:00:00Z' }]],
    ['an accepted request with chat', 'p2', [{ id: 'r2', requester_id: 'user-1', donor_id: 'p2', donor_name: 'Ravi M', blood_group: 'A+', units: 2, hospital_name: 'Govt Hospital', city: 'Chennai', status: 'ACCEPTED', created_at: '2026-11-23T10:00:00Z' }]],
    ['general updates', 'general', []],
  ])('conversation page (%s) has no detectable violations', async (_name, personId, requests) => {
    const { container } = renderWithAuth(<PageShell><ConversationPage /></PageShell>, {
      auth: makeAuth({ donors, notifications, requests }),
      route: `/messages/${personId}`,
      path: '/messages/:personId',
    })
    expect(container.querySelector('h1')).not.toBeNull()
    expect(await violations(container)).toEqual([])
  })

  it('donor detail page has no detectable violations', async () => {
    const { container } = renderWithAuth(<PageShell><DonorDetailPage /></PageShell>, {
      auth: makeAuth({ donors, notifications }),
      route: '/donor/d1',
      path: '/donor/:id',
    })
    expect(container.querySelector('h1')?.textContent).toMatch(/Donor 1a2b/)
    expect(await violations(container)).toEqual([])
  })

  it('request dialog has no detectable violations', async () => {
    const { container } = renderWithAuth(
      <PageShell><RequestDonorDialog open onClose={() => {}} donors={[donors[0], { id: 'd2', name: 'Donor 3c4d', blood_group: 'O+', city: 'Chennai' }]} initialBloodGroup="O+" initialCity="Chennai" /></PageShell>,
      { auth: makeAuth({ donors, notifications }), route: '/request-blood' },
    )
    expect(container.querySelector('[role="dialog"]')).not.toBeNull()
    expect(await violations(container)).toEqual([])
  })

  it('request page with a blood group chosen has no detectable violations', async () => {
    const { container } = renderWithAuth(<PageShell><RequestBloodPage /></PageShell>, { auth: makeAuth({ donors, notifications }), route: '/request-blood' })
    act(() => container.querySelector('input[type="radio"][value="O-"]').click())
    expect(await screen.findByRole('checkbox', { name: /Donor 1a2b/ })).toBeTruthy()
    expect(await violations(container)).toEqual([])
  })

  it('complete-your-profile page has no detectable violations', async () => {
    const googleProfile = { id: 'user-1', email: 'asha@gmail.com', full_name: 'Asha K', blood_group: null, phone_number: '', date_of_birth: null, city: '', country: 'India' }
    const { container } = renderWithAuth(<CompleteProfilePage />, { auth: makeAuth({ profile: googleProfile }), route: '/complete-profile' })
    expect(container.querySelector('h1')?.textContent).toBe('Complete your profile')
    expect(await violations(container)).toEqual([])
  })

  it('location dialog has no detectable violations', async () => {
    const { container } = renderWithAuth(<LocationPermissionModal open onAllow={() => {}} onDecline={() => {}} onClose={() => {}} status={{ type: 'error', message: 'Denied' }} />)
    expect(await violations(container)).toEqual([])
  })
})
