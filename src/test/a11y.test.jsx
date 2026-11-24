// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import axe from 'axe-core'
import PageShell from '../components/PageShell.jsx'
import HomePage from '../pages/HomePage.jsx'
import FindBloodPage from '../pages/FindBloodPage.jsx'
import RequestBloodPage from '../pages/RequestBloodPage.jsx'
import ProfilePage from '../pages/ProfilePage.jsx'
import NotificationsPage from '../pages/NotificationsPage.jsx'
import LoginPage from '../pages/LoginPage.jsx'
import RegisterPage from '../pages/RegisterPage.jsx'
import ForgotPasswordPage from '../pages/ForgotPasswordPage.jsx'
import ResetPasswordPage from '../pages/ResetPasswordPage.jsx'
import SettingsPage from '../pages/SettingsPage.jsx'
import LegalPage from '../pages/LegalPage.jsx'
import LocationPermissionModal from '../components/LocationPermissionModal.jsx'
import TwoStepPrompt from '../components/TwoStepPrompt.jsx'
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
  ['profile', <PageShell key="p"><ProfilePage /></PageShell>, '/profile'],
  ['notifications', <PageShell key="n"><NotificationsPage /></PageShell>, '/notifications'],
  ['settings', <PageShell key="s"><SettingsPage /></PageShell>, '/settings'],
  ['safety', <PageShell key="l"><LegalPage /></PageShell>, '/safety'],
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

  it('location dialog has no detectable violations', async () => {
    const { container } = renderWithAuth(<LocationPermissionModal open onAllow={() => {}} onDecline={() => {}} onClose={() => {}} status={{ type: 'error', message: 'Denied' }} />)
    expect(await violations(container)).toEqual([])
  })
})
