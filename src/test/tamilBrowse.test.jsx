// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import PageShell from '../components/PageShell.jsx'
import HomePage from '../pages/HomePage.jsx'
import { LanguageContext, makeTranslator } from '../lib/i18n.js'
import tamilDictionary from '../data/i18n/ta/index.js'
import { makeAuth, renderWithAuth } from './renderWithAuth.jsx'

vi.mock('../lib/supabaseClient.js', () => ({ isSupabaseConfigured: false, supabase: {} }))

afterEach(cleanup)

const tamil = { language: 'ta', setLanguage: () => {}, t: makeTranslator(tamilDictionary) }

describe('home page in Tamil', () => {
  it('shows Tamil headings and navigation instead of English', () => {
    renderWithAuth(
      <LanguageContext.Provider value={tamil}>
        <PageShell><HomePage /></PageShell>
      </LanguageContext.Provider>,
      { auth: makeAuth(), route: '/' },
    )

    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading.textContent).toBe('இரத்தக் கொடையாளர்கள், உடனே')
    expect(screen.getByRole('heading', { name: 'இது எப்படிச் செயல்படுகிறது' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: /Find blood donors/ })).toBeNull()

    const nav = screen.getByRole('navigation', { name: 'முதன்மை' })
    expect(nav.textContent).toContain('இரத்தம் தேடுங்கள்')
    expect(screen.getByRole('button', { name: /கொடையாளர் தேடல்/ })).toBeTruthy()
  })
})
