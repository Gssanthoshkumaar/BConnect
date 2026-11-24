// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import LoginPage from '../pages/LoginPage.jsx'
import RegisterPage from '../pages/RegisterPage.jsx'
import { EnglishOnly } from '../components/LanguageProvider.jsx'
import { LanguageContext, makeTranslator } from '../lib/i18n.js'
import tamilDictionary from '../data/i18n/ta/index.js'
import { makeAuth, renderWithAuth } from './renderWithAuth.jsx'

vi.mock('../lib/supabaseClient.js', () => ({ isSupabaseConfigured: false, supabase: {} }))
vi.mock('../lib/authProviders.js', () => ({ isGoogleSignInEnabled: vi.fn().mockResolvedValue(false) }))

afterEach(cleanup)

const signedOut = () => makeAuth({ session: null, user: null, profile: null })
const tamil = { language: 'ta', setLanguage: () => {}, t: makeTranslator(tamilDictionary) }
// The app wraps these routes in <EnglishOnly> (src/components/AppRoutes.jsx).
const inTamilSite = (ui) => <LanguageContext.Provider value={tamil}><EnglishOnly>{ui}</EnglishOnly></LanguageContext.Provider>

describe('Sign-in screens while the site is in Tamil', () => {
  it('keeps the log-in page in English, with no language switch on the card', () => {
    // '/login' is a placeholder route in renderWithAuth, so use another path.
    renderWithAuth(inTamilSite(<LoginPage />), { auth: signedOut(), route: '/sign-in' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Where Every Drop/)
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /change language/ })).toBeNull()
    expect(document.querySelector('[lang="en"]')).not.toBeNull()
  })

  it('keeps the sign-up page in English', () => {
    renderWithAuth(inTamilSite(<RegisterPage />), { auth: signedOut(), route: '/sign-up' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Become a Lifesaver/)
    expect(screen.getByRole('button', { name: 'Next' })).toBeTruthy()
  })

  it('has the Tamil ready for these pages if the choice changes', () => {
    expect(tamil.t('Log in')).toBe('உள்நுழை')
    expect(tamil.t('Enter your email address.')).toBe('உங்கள் மின்னஞ்சல் முகவரியை உள்ளிடுங்கள்.')
  })
})
