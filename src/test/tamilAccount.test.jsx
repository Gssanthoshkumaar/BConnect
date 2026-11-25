// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SettingsPage from '../pages/SettingsPage.jsx'
import LocationPermissionModal from '../components/LocationPermissionModal.jsx'
import { LanguageContext, makeTranslator } from '../lib/i18n.js'
import tamilDictionary from '../data/i18n/ta/index.js'
import { renderWithAuth } from './renderWithAuth.jsx'

vi.mock('../lib/supabaseClient.js', () => ({ isSupabaseConfigured: false, supabase: {} }))

afterEach(cleanup)

function inTamil(ui, setLanguage = vi.fn()) {
  return (
    <LanguageContext.Provider value={{ language: 'ta', setLanguage, t: makeTranslator(tamilDictionary) }}>
      {ui}
    </LanguageContext.Provider>
  )
}

describe('Account screens in Tamil', () => {
  it('shows Settings, its Your data section and the language row in Tamil', () => {
    renderWithAuth(inTamil(<SettingsPage />), { route: '/settings' })
    expect(screen.getByRole('heading', { level: 1, name: 'அமைப்புகள்' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'உங்கள் தரவு' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'என் தரவைப் பதிவிறக்கு' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'என் கணக்கை நீக்கு' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'மொழி' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'தொடர்புப் பகிர்வு' })).toBeTruthy()
    expect(screen.getByText(/தொடர்புப் பகிர்வும் தடுப்பும்/)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Your data' })).toBeNull()
  })

  it('switches back to English from the language row', async () => {
    const setLanguage = vi.fn()
    renderWithAuth(inTamil(<SettingsPage />, setLanguage), { route: '/settings' })
    await userEvent.setup().click(screen.getByRole('button', { name: /English/ }))
    expect(setLanguage).toHaveBeenCalledWith('en')
  })

  it('translates the finished "Location set to" message from the location hook', () => {
    renderWithAuth(inTamil(
      <LocationPermissionModal open onAllow={() => {}} onDecline={() => {}} onClose={() => {}} loading={false} status={{ type: 'success', message: 'Location set to Chennai.' }} />,
    ))
    expect(screen.getByRole('status').textContent).toBe('இருப்பிடம் Chennai என அமைக்கப்பட்டது.')
  })
})
