// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'
import LanguageProvider from '../components/LanguageProvider.jsx'
import ChatBot from '../components/ChatBot.jsx'
import {
  evaluateDonationEligibility,
  validateEmergencyRequest,
  submitEmergencyBloodRequest,
} from '../lib/chatbotApi.js'
import { findVerifiedBloodBanks, cityFromPinCode } from '../data/bloodBanks.js'
import { checkRateLimit, validateChatPayload, generateChatReply } from '../../server/chatbotService.js'

function renderChatbot(authOverrides = {}) {
  const authValue = {
    user: null,
    session: null,
    profile: null,
    donors: [],
    requests: [],
    notifications: [],
    refreshData: vi.fn(),
    ...authOverrides,
  }
  return render(
    <LanguageProvider>
      <AuthContext.Provider value={authValue}>
        <MemoryRouter>
          <ChatBot />
        </MemoryRouter>
      </AuthContext.Provider>
    </LanguageProvider>,
  )
}

describe('B Connect Smart AI Blood Assistant', () => {
  beforeEach(() => {
    window.localStorage.clear()
    Element.prototype.scrollIntoView = vi.fn()
  })

  afterEach(() => {
    cleanup()
  })

  it('validates chat payloads and enforces server rate limiting', () => {
    expect(validateChatPayload(null).valid).toBe(false)
    expect(validateChatPayload({ message: '   ' }).valid).toBe(false)
    expect(validateChatPayload({ message: 'x'.repeat(801) }).valid).toBe(false)

    const ok = validateChatPayload({ message: 'Can O- donate to A+?', language: 'ta' })
    expect(ok.valid).toBe(true)
    expect(ok.language).toBe('ta')

    const key = `test-ip-${Date.now()}`
    for (let i = 0; i < 20; i += 1) {
      expect(checkRateLimit(key, 1000).allowed).toBe(true)
    }
    const blocked = checkRateLimit(key, 1000)
    expect(blocked.allowed).toBe(false)
    expect(blocked.retryAfterSec).toBeGreaterThan(0)
  })

  it('returns safe offline fallback when GEMINI_API_KEY is missing', async () => {
    const res = await generateChatReply({ message: 'Hello', language: 'en', history: [] }, {})
    expect(res.status).toBe(200)
    expect(res.body.offline).toBe(true)
    expect(res.body.suggestions.length).toBeGreaterThanOrEqual(3)
  })

  it('evaluates donation eligibility with educational disclaimer only', () => {
    const pass = evaluateDonationEligibility({
      age: 24,
      weightKg: 60,
      daysSinceLastDonation: 'never',
      hasHealthRisk: false,
    })
    expect(pass.mayBeEligible).toBe(true)
    expect(pass.disclaimer).toContain('does not guarantee eligibility')

    const defer = evaluateDonationEligibility({
      age: 16,
      weightKg: 40,
      daysSinceLastDonation: '30',
      hasHealthRisk: true,
    })
    expect(defer.mayBeEligible).toBe(false)
    expect(defer.reasons.length).toBe(4)
  })

  it('validates emergency requests and handles preview mode safely', async () => {
    expect(validateEmergencyRequest({ bloodGroup: 'INVALID' })).toContain('valid blood group')
    const validForm = {
      bloodGroup: 'O+',
      city: 'Chennai',
      hospitalName: 'Apollo Hospitals, Greams Road',
      units: '2',
      urgency: 'Immediate (within 2 hours)',
      contactInfo: '+919876543210',
      verificationNote: 'ICU Bed 4 emergency',
    }
    expect(validateEmergencyRequest(validForm)).toBe('')
    const res = await submitEmergencyBloodRequest(validForm, { user: null, donors: [] })
    expect(res.mode).toBe('preview')
  })

  it('finds verified blood banks by PIN or GPS without fabricating stock', () => {
    expect(cityFromPinCode('600003')).toBe('Chennai')
    const chennai = findVerifiedBloodBanks({ query: '600003', limit: 3 })
    expect(chennai.banks.length).toBe(3)
    expect(chennai.banks[0].stockVerifiedAt).toBeNull()
    expect(chennai.banks[0].directionsUrl).toContain('google.com/maps')

    const unknown = findVerifiedBloodBanks({ query: 'AtlantisCity999' })
    expect(unknown.banks).toEqual([])
  })

  it('renders 4 default quick actions and runs all guided flows', async () => {
    renderChatbot()
    fireEvent.click(screen.getByRole('button', { name: /open b connect ai assistant/i }))

    expect(screen.getByText('B Connect AI Assistant')).toBeTruthy()
    expect(screen.getByText('Am I eligible to donate?')).toBeTruthy()
    expect(screen.getByText('How to use B Connect?')).toBeTruthy()
    expect(screen.getByText('Emergency blood request')).toBeTruthy()
    expect(screen.getByText('Nearby blood banks')).toBeTruthy()

    // Flow A: Eligibility
    fireEvent.click(screen.getByText('Am I eligible to donate?'))
    fireEvent.change(screen.getByPlaceholderText('Age (years)'), { target: { value: '25' } })
    fireEvent.change(screen.getByPlaceholderText('Weight (kg)'), { target: { value: '62' } })
    fireEvent.click(screen.getByRole('button', { name: /check educational guidance/i }))
    expect(screen.getByText(/may meet basic general guidelines/i)).toBeTruthy()

    // Flow B: How to use B Connect
    fireEvent.click(screen.getAllByText('How to use B Connect?')[0])
    expect(screen.getByText('Donor registration guide')).toBeTruthy()
    fireEvent.click(screen.getByText('Donor registration guide'))
    expect(screen.getByText(/Turn Availability ON/i)).toBeTruthy()

    // Flow C: Emergency blood request (validation -> summary -> confirm)
    fireEvent.click(screen.getAllByText('Emergency blood request')[0])
    fireEvent.click(screen.getByRole('button', { name: 'O+' }))
    fireEvent.change(screen.getByPlaceholderText(/city or district/i), { target: { value: 'Chennai' } })
    fireEvent.change(screen.getByPlaceholderText(/hospital name/i), { target: { value: 'Apollo Hospitals' } })
    fireEvent.change(screen.getByPlaceholderText(/contact phone/i), { target: { value: '+919876543210' } })
    fireEvent.change(screen.getByPlaceholderText(/verification note/i), { target: { value: 'Ward 3 urgent' } })
    fireEvent.click(screen.getByRole('button', { name: /review summary/i }))
    expect(screen.getByRole('button', { name: /confirm & send/i })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /confirm & send/i }))
    await waitFor(() => {
      expect(screen.getByText(/Sign in with a configured Supabase account/i)).toBeTruthy()
    })

    // Flow D: Nearby blood banks
    fireEvent.click(screen.getAllByText('Nearby blood banks')[0])
    fireEvent.change(screen.getByPlaceholderText(/city, district or 6-digit pin/i), { target: { value: '600003' } })
    fireEvent.click(screen.getByRole('button', { name: /^find$/i }))
    expect(screen.getByText('Rajiv Gandhi Government General Hospital')).toBeTruthy()
    expect(screen.getAllByText(/Not recently verified/i).length).toBeGreaterThan(0)
  })
})
