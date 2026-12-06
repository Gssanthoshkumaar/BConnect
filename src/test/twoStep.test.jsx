// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TwoStepPrompt from '../components/TwoStepPrompt.jsx'
import TwoStepSettings from '../components/TwoStepSettings.jsx'
import { cleanCode, codeErrorMessage } from '../lib/mfa.js'
import { withCaptcha } from '../lib/captcha.js'
import { makeAuth, renderWithAuth } from './renderWithAuth.jsx'

const mfa = vi.hoisted(() => ({ factors: [], calls: [], verifyError: null, level: 'aal1' }))
vi.mock('../lib/supabaseClient.js', () => {
  const chain = { select: () => chain, eq: () => chain, limit: () => chain, maybeSingle: async () => ({ data: null, error: null }) }
  return {
    isSupabaseConfigured: true,
    supabase: {
      from: () => chain,
      auth: {
        mfa: {
          listFactors: async () => ({ data: { all: mfa.factors }, error: null }),
          unenroll: async ({ factorId }) => { mfa.calls.push(['unenroll', factorId]); return { error: null } },
          enroll: async () => { mfa.calls.push(['enroll']); return { data: { id: 'new-factor', totp: { qr_code: 'data:image/svg+xml;utf8,<svg/>', secret: 'ABCDEF123456' } }, error: null } },
          challengeAndVerify: async ({ factorId, code }) => { mfa.calls.push(['verify', factorId, code]); return { error: mfa.verifyError } },
          getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: mfa.level, nextLevel: mfa.level }, error: null }),
        },
      },
    },
  }
})

beforeEach(() => { mfa.factors = []; mfa.calls = []; mfa.verifyError = null; mfa.level = 'aal1' })
afterEach(cleanup)

describe('Two-step code at log-in', () => {
  it('asks for six digits, then verifies the cleaned code', async () => {
    const user = userEvent.setup()
    mfa.factors = [{ id: 'f1', factor_type: 'totp', status: 'verified' }]
    renderWithAuth(<TwoStepPrompt />, { auth: makeAuth(), route: '/verify' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Enter Your Code')
    const field = screen.getByLabelText('6-digit code')
    expect(field.getAttribute('inputmode')).toBe('numeric')
    expect(field.getAttribute('autocomplete')).toBe('one-time-code')

    await user.type(field, '12a')
    await user.click(await screen.findByRole('button', { name: 'Verify and continue' }))
    expect(screen.getByRole('alert').textContent).toMatch(/6-digit code/)
    expect(document.activeElement).toBe(field)

    await user.clear(field)
    await user.type(field, '123 456')
    await user.click(screen.getByRole('button', { name: 'Verify and continue' }))
    expect(mfa.calls).toContainEqual(['verify', 'f1', '123456'])
  })

  it('explains a wrong code and offers to log out', async () => {
    const user = userEvent.setup()
    const signOut = vi.fn(async () => {})
    mfa.factors = [{ id: 'f1', factor_type: 'totp', status: 'verified' }]
    mfa.verifyError = { message: 'Invalid TOTP code entered' }
    renderWithAuth(<TwoStepPrompt />, { auth: makeAuth({ signOut }), route: '/verify' })
    await user.type(screen.getByLabelText('6-digit code'), '000000')
    await user.click(await screen.findByRole('button', { name: 'Verify and continue' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/did not work/)
    await user.click(screen.getByRole('button', { name: 'Log out' }))
    expect(signOut).toHaveBeenCalled()
  })
})

describe('Two-step code at log-in: logging out', () => {
  it('says so when logging out fails instead of failing silently', async () => {
    const user = userEvent.setup()
    const signOut = vi.fn(async () => { throw new Error('offline') })
    mfa.factors = [{ id: 'f1', factor_type: 'totp', status: 'verified' }]
    renderWithAuth(<TwoStepPrompt />, { auth: makeAuth({ signOut }), route: '/verify' })
    await user.click(screen.getByRole('button', { name: 'Log out' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Logging out failed. Check your connection and try again.')
  })

  it('points to B Connect support, not a partner administrator', () => {
    renderWithAuth(<TwoStepPrompt />, { auth: makeAuth(), route: '/verify' })
    expect(screen.getByText(/Contact B Connect support to reset your two-step verification/)).toBeTruthy()
    expect(screen.queryByText(/partner/i)).toBeNull()
  })
})

describe('Two-step setup in Settings', () => {
  it('clears a half-finished setup, shows the QR code and key, and turns on', async () => {
    const user = userEvent.setup()
    mfa.factors = [{ id: 'stale', factor_type: 'totp', status: 'unverified' }]
    renderWithAuth(<TwoStepSettings />, { route: '/settings' })
    await user.click(await screen.findByRole('button', { name: 'Set up' }))
    expect(mfa.calls.slice(0, 2)).toEqual([['unenroll', 'stale'], ['enroll']])
    expect(screen.getByAltText(/QR code/).getAttribute('src')).toMatch(/^data:image\/svg\+xml/)
    expect(screen.getByText('ABCDEF123456')).toBeTruthy()
    await user.type(screen.getByLabelText(/Enter the 6-digit code/), '654321')
    await user.click(screen.getByRole('button', { name: 'Turn on' }))
    expect(mfa.calls).toContainEqual(['verify', 'new-factor', '654321'])
    expect((await screen.findByRole('status')).textContent).toMatch(/is on/)
    expect(screen.getByText('On')).toBeTruthy()
  })
})

describe('helpers', () => {
  it('cleans pasted codes and words errors for people', () => {
    expect(cleanCode(' 123-456 ')).toBe('123456')
    expect(codeErrorMessage({ status: 429, message: 'x' })).toMatch(/Too many attempts/)
    expect(codeErrorMessage({ message: 'Failed to fetch' })).toMatch(/offline/)
  })

  it('leaves auth options unchanged while the bot check is off', () => {
    expect(withCaptcha({ redirectTo: '/x' }, 'token')).toEqual({ redirectTo: '/x' })
  })
})
