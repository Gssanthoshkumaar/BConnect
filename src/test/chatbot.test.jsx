// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { AuthContext } from '../lib/auth.js'
import LanguageProvider from '../components/LanguageProvider.jsx'
import ChatBot from '../components/ChatBot.jsx'
import FormattedText from '../components/chat/FormattedText.jsx'
import {
  evaluateDonationEligibility,
  validateEmergencyRequest,
  submitEmergencyBloodRequest,
} from '../lib/chatbotApi.js'
import { findVerifiedBloodBanks, cityFromPinCode } from '../data/bloodBanks.js'
import { SUGGESTION_ACTIONS, matchExactIntent, matchGuideIntent, suggestionLabel, welcomeActions, welcomeHint } from '../lib/chatIntents.js'
import { SUGGESTION_IDS, chatPageFor } from '../data/chatbotSuggestions.js'
import { makeTranslator } from '../lib/i18n.js'
import tamilDictionary from '../data/i18n/ta/index.js'
import * as content from '../data/chatbotContent.js'
import { ASK_ERRORS, URGENCY_OPTIONS, checkEmergencyRequest } from '../lib/chatbotApi.js'

vi.mock('../lib/supabaseClient.js', () => ({ isSupabaseConfigured: false, supabase: {} }))

// Load the lazy panel once up front so each test's first open is quick.
beforeAll(() => import('../components/chat/ChatPanel.jsx'))

function CurrentPath() {
  return <output data-testid="path">{useLocation().pathname}</output>
}

const COMPLETE_PROFILE = { id: 'me', full_name: 'Kabilan V', blood_group: 'O+', phone_number: '+919800000001', date_of_birth: '1995-01-01', city: 'Chennai' }

function renderChatbot(authOverrides = {}, route = '/') {
  const authValue = {
    user: null,
    session: null,
    profile: null,
    donors: [],
    requests: [],
    notifications: [],
    refreshData: vi.fn(),
    refreshRequests: vi.fn(),
    ...authOverrides,
  }
  return render(
    <LanguageProvider>
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={[route]}>
          <ChatBot />
          <CurrentPath />
        </MemoryRouter>
      </AuthContext.Provider>
    </LanguageProvider>,
  )
}

const signedIn = (overrides = {}) => ({
  user: { id: 'me' },
  session: { access_token: 'token-me', user: { id: 'me' } },
  profile: COMPLETE_PROFILE,
  ...overrides,
})

async function openAssistant() {
  fireEvent.click(screen.getByRole('button', { name: /open b connect assist/i }))
  // The first open downloads the panel module, which can be slow on a busy machine.
  return screen.findByRole('dialog', { name: 'B Connect Assist' }, { timeout: 4000 })
}

const actionRows = () => within(screen.getByRole('list', { name: 'Quick actions' })).getAllByRole('button').map((b) => b.textContent)
const pills = () => within(screen.getByRole('list', { name: 'Suggested questions' })).getAllByRole('button').map((b) => b.textContent)
const path = () => screen.getByTestId('path').textContent

function type(text, label = 'Your question') {
  fireEvent.change(screen.getByLabelText(label), { target: { value: text } })
  fireEvent.submit(screen.getByLabelText(label).closest('form'))
}

const validForm = {
  bloodGroup: 'O+',
  city: 'Chennai',
  hospitalName: 'Apollo Hospitals, Greams Road',
  units: '2',
  urgency: 'Immediate (within 2 hours)',
}

describe('B Connect Assist', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('evaluates donation eligibility with a guide-only disclaimer', () => {
    const pass = evaluateDonationEligibility({ age: 24, weightKg: 60, daysSinceLastDonation: 'never', hasHealthRisk: false })
    expect(pass.mayBeEligible).toBe(true)
    expect(pass.disclaimer).toMatch(/only a guide, not a promise/)
    expect(pass.disclaimer).toMatch(/blood bank decides/)

    const defer = evaluateDonationEligibility({ age: 16, weightKg: 40, daysSinceLastDonation: '30', hasHealthRisk: true })
    expect(defer.mayBeEligible).toBe(false)
    expect(defer.reasons.length).toBe(4)
    expect(defer.codes).toEqual(['age', 'weight', 'gap', 'health'])
  })

  it('uses the Help page gap: 3 months for men, 4 months for women', () => {
    const base = { age: 30, weightKg: 60, hasHealthRisk: false }
    // 3 to 4 months ago.
    expect(evaluateDonationEligibility({ ...base, sex: 'male', daysSinceLastDonation: '105' }).mayBeEligible).toBe(true)
    expect(evaluateDonationEligibility({ ...base, sex: 'female', daysSinceLastDonation: '105' }).codes).toEqual(['gap'])
    // Unknown sex: the longer gap applies.
    expect(evaluateDonationEligibility({ ...base, sex: '', daysSinceLastDonation: '105' }).codes).toEqual(['gap'])
    expect(evaluateDonationEligibility({ ...base, sex: 'male', daysSinceLastDonation: '60' }).codes).toEqual(['gap'])
    expect(evaluateDonationEligibility({ ...base, sex: 'female', daysSinceLastDonation: '150' }).mayBeEligible).toBe(true)
    expect(content.LOCAL_ANSWERS.donation_gap.text).toContain('3 months (men) or 4 months (women)')
  })

  it('validates emergency requests without asking for a phone number', async () => {
    expect(validateEmergencyRequest({ bloodGroup: 'INVALID' })).toContain('valid blood group')
    expect(validateEmergencyRequest(validForm)).toBe('')
    // The coordinator alert rejects hospital names over 120 characters.
    expect(validateEmergencyRequest({ ...validForm, hospitalName: 'H'.repeat(121) })).toContain('hospital name')
    const res = await submitEmergencyBloodRequest(validForm, { user: null, donors: [] })
    expect(res.mode).toBe('preview')
  })

  it('finds verified blood banks by PIN or GPS without fabricating stock', () => {
    expect(cityFromPinCode('600003')).toBe('Chennai')
    const chennai = findVerifiedBloodBanks({ query: '600003', limit: 3 })
    expect(chennai.length).toBe(3)
    expect(chennai[0]).not.toHaveProperty('stock')
    expect(chennai[0].directionsUrl).toContain('google.com/maps')

    const near = findVerifiedBloodBanks({ coords: { lat: 9.93, lng: 78.12 }, limit: 1 })
    expect(near[0].city).toBe('Madurai')

    expect(findVerifiedBloodBanks({ query: 'AtlantisCity999' })).toEqual([])
  })

  it('renders bold and italic text and drops stray asterisks', () => {
    const { container } = render(<FormattedText text={'**Bold** and *italic* 5 * 3\n* item'} />)
    expect(container.querySelector('strong').textContent).toBe('Bold')
    expect(container.querySelector('em').textContent).toBe('italic')
    expect(container.textContent).not.toContain('*')
    expect(container.textContent).toContain('• item')
  })

  it('treats only exact labels as local actions', () => {
    expect(matchExactIntent('Am I eligible to donate?')).toBe('eligibility')
    expect(matchExactIntent('  nearby blood banks ')).toBe('blood_banks')
    expect(matchExactIntent('How does B Connect work?')).toBe('how_to_use')
    expect(matchExactIntent('More options')).toBeNull()
    expect(matchExactIntent('Am I eligible after malaria?')).toBeNull()
    expect(matchExactIntent('Is there a blood bank open at night?')).toBeNull()
    // Typed Tamil labels are matched through the current translator.
    const ta = makeTranslator(tamilDictionary)
    expect(matchExactIntent('அருகிலுள்ள இரத்த வங்கிகள்', ta)).toBe('blood_banks')
    expect(matchExactIntent('B Connect எப்படி வேலை செய்கிறது?', ta)).toBe('how_to_use')
    expect(matchExactIntent('அருகிலுள்ள இரத்த வங்கிகள்')).toBeNull()
  })

  it('answers short website how-to questions locally and leaves health questions to the server', () => {
    expect(matchGuideIntent('How do I delete my account?')).toBe('guide_delete')
    expect(matchGuideIntent('how can I turn on 2FA')).toBe('guide_two_step')
    expect(matchGuideIntent('How do I change the language')).toBe('guide_language')
    expect(matchGuideIntent('How do I hide myself?')).toBe('guide_availability')
    expect(matchGuideIntent('What happens once the donor accepts?')).toBe('guide_after_accept')
    expect(matchGuideIntent('How do I send a request?')).toBe('guide_request')
    expect(matchGuideIntent('How do I find donors in Chennai?')).toBe('guide_find')
    expect(matchGuideIntent('Can I donate after malaria?')).toBeNull()
    expect(matchGuideIntent('Can O- give to A+?')).toBeNull()
    expect(matchGuideIntent(`How do I find donors ${'x'.repeat(200)}`)).toBeNull()
  })

  it('has a label and a local action for every id the server may send', () => {
    for (const id of SUGGESTION_IDS) {
      expect(SUGGESTION_ACTIONS[id], id).toBeTruthy()
      expect(suggestionLabel(id), id).not.toBe('')
    }
    // Every how-to "Take me there" opens a real page of the app.
    const routes = ['/find-blood', '/request-blood', '/dashboard', '/profile', '/settings', '/notifications']
    for (const answer of Object.values(content.LOCAL_ANSWERS)) {
      if (answer.go) expect(routes).toContain(answer.go)
      expect(answer.suggestions.length).toBeLessThanOrEqual(2)
    }
  })

  it('maps pathnames to the page names the server accepts', () => {
    expect(chatPageFor('/')).toBe('home')
    expect(chatPageFor('/find-blood')).toBe('find_blood')
    expect(chatPageFor('/request-blood')).toBe('request_blood')
    expect(chatPageFor('/messages/abc-123')).toBe('messages')
    expect(chatPageFor('/complete-profile')).toBe('complete_profile')
    expect(chatPageFor('/donor/abc')).toBe('other')
    expect(chatPageFor('/home')).toBe('other')
  })

  it('chooses at most 4 welcome actions from what is going on', () => {
    expect(welcomeActions({}, 'home')).toEqual(['how_to_use', 'eligibility', 'blood_banks', 'sign_in'])
    const user = { id: 'me' }
    const incomplete = welcomeActions({ user, profile: { id: 'me', full_name: 'K' } }, 'home')
    expect(incomplete[0]).toBe('complete_profile')
    expect(welcomeHint({ user, profile: { id: 'me' } }, 'home')).toBe(content.CONTEXT_HINTS.profile_incomplete)

    const busy = welcomeActions({
      user,
      profile: COMPLETE_PROFILE,
      requests: [{ id: 'r1', requester_id: 'me', status: 'PENDING' }],
      notifications: [{ id: 'n1', status: 'unread' }],
    }, 'home')
    expect(busy).toEqual(['open_alerts', 'request_status', 'find_donors', 'emergency_request'])

    // On Find blood: how to choose, and no link to the page already open.
    const onFind = welcomeActions({ user, profile: COMPLETE_PROFILE }, 'find_blood')
    expect(onFind[0]).toBe('guide_choose_donor')
    expect(onFind).not.toContain('find_donors')
    for (const ids of [incomplete, busy, onFind]) expect(ids.length).toBeLessThanOrEqual(4)
  })

  it('has Tamil for every text the assistant shows through a variable', () => {
    const keys = [
      ...Object.values(content.ACTION_LABELS),
      ...Object.values(content.NAV_TARGETS).map((target) => target.page),
      content.WELCOME_NAMED,
      content.WELCOME_TEXT,
      content.MENU_PROMPT,
      ...Object.values(content.CONTEXT_HINTS),
      ...Object.values(content.LOCAL_ANSWERS).map((a) => a.text),
      ...Object.values(content.FLOW_INTROS),
      ...Object.values(content.ELIGIBILITY_REASONS),
      content.ELIGIBILITY_DISCLAIMER,
      ...Object.values(content.REQUEST_STATUS_LABELS),
      ...Object.values(ASK_ERRORS),
      ...URGENCY_OPTIONS,
      checkEmergencyRequest({}).message,
      checkEmergencyRequest({ bloodGroup: 'O+' }).message,
      checkEmergencyRequest({ bloodGroup: 'O+', city: 'Chennai' }).message,
      checkEmergencyRequest({ bloodGroup: 'O+', city: 'Chennai', hospitalName: 'Apollo', units: '0' }).message,
      checkEmergencyRequest({ bloodGroup: 'O+', city: 'Chennai', hospitalName: 'Apollo', units: '1' }).message,
    ]
    expect(keys.filter((key) => !tamilDictionary[key])).toEqual([])
    // The name stays in English inside Tamil text.
    expect(tamilDictionary[content.WELCOME_TEXT]).toContain('B Connect Assist')
  })

  it('keeps the panel out of the page until the launcher is first used', async () => {
    renderChatbot()
    const launcher = screen.getByRole('button', { name: 'Open B Connect Assist' })
    expect(launcher.getAttribute('aria-expanded')).toBe('false')
    expect(launcher.hasAttribute('aria-controls')).toBe(false)
    expect(launcher.getAttribute('aria-haspopup')).toBe('dialog')
    expect(screen.queryByText('B Connect Assist')).toBeNull()

    const dialog = await openAssistant()
    const close = screen.getByRole('button', { name: 'Close B Connect Assist' })
    expect(close.getAttribute('aria-expanded')).toBe('true')
    expect(document.getElementById(close.getAttribute('aria-controls'))).toBe(dialog)
    // One header line: the name, language, new chat and minimise.
    expect(within(dialog).getByRole('heading', { level: 2 }).textContent).toBe('B Connect Assist')
    expect(within(dialog).getByRole('button', { name: /change language/i }).textContent).toBe('தமிழ்')
    expect(within(dialog).getByRole('button', { name: 'New chat' })).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: 'Minimize assistant' })).toBeTruthy()
    expect(screen.getByText(/^Hi, I'm B Connect Assist\./)).toBeTruthy()
    expect(screen.queryByText(/Smart|AI-powered/)).toBeNull()
  })

  it('closes on Escape and returns focus to the launcher', async () => {
    renderChatbot()
    await openAssistant()
    const input = screen.getByLabelText('Your question')
    input.focus()
    fireEvent.keyDown(input, { key: 'Escape' })
    const launcher = screen.getByRole('button', { name: /open b connect assist/i })
    expect(launcher.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(launcher)
    expect(document.getElementById(launcher.getAttribute('aria-controls')).hidden).toBe(true)
  })

  it('removes the old shared chat history key', () => {
    window.localStorage.setItem('bconnect_ai_chat_v2', JSON.stringify([{ role: 'user', text: 'old' }]))
    renderChatbot()
    expect(window.localStorage.getItem('bconnect_ai_chat_v2')).toBeNull()
  })

  it('greets a signed-out visitor with 4 actions and a small sign-in hint', async () => {
    renderChatbot()
    await openAssistant()
    expect(actionRows()).toEqual(['How does B Connect work?', 'Am I eligible to donate?', 'Nearby blood banks', 'Sign in or create an account'])
    const input = screen.getByLabelText('Your question')
    expect(input.getAttribute('placeholder')).toBe('Ask a question…')
    expect(document.getElementById(input.getAttribute('aria-describedby')).textContent).toBe('Sign in to ask your own questions.')

    fireEvent.click(screen.getByRole('button', { name: 'Sign in or create an account' }))
    expect(path()).toBe('/login')
    expect(screen.getByText('Opening Sign in.')).toBeTruthy()
  })

  it('greets by first name and puts an unfinished profile first', async () => {
    renderChatbot(signedIn({ profile: { id: 'me', full_name: 'Kabilan V', blood_group: '', city: '' } }))
    await openAssistant()
    expect(screen.getByText(/^Hi Kabilan, I'm B Connect Assist\./)).toBeTruthy()
    expect(screen.getByText(content.CONTEXT_HINTS.profile_incomplete)).toBeTruthy()
    expect(actionRows()[0]).toBe('Finish my profile')
    expect(actionRows().length).toBeLessThanOrEqual(4)
    expect(screen.queryByText('Sign in to ask your own questions.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Finish my profile' }))
    expect(path()).toBe('/complete-profile')
  })

  it('offers to check open requests and alerts when there are some', async () => {
    renderChatbot(signedIn({
      requests: [{ id: 'r1', requester_id: 'me', status: 'PENDING', blood_group: 'O+', donor_name: 'Ravi', hospital_name: 'Apollo' }],
      notifications: [{ id: 'n1', status: 'unread' }],
    }))
    await openAssistant()
    expect(actionRows()).toEqual(['Open my alerts', 'Check my requests', 'Find donors', 'Request blood'])
    fireEvent.click(screen.getByRole('button', { name: 'Check my requests' }))
    expect(screen.getByRole('group', { name: 'Your requests' }).textContent).toContain('Waiting')
  })

  it('runs the flows with at most 2 follow-up pills, "More options" and "Take me there"', async () => {
    renderChatbot()
    await openAssistant()

    // Eligibility check.
    fireEvent.click(screen.getByRole('button', { name: 'Am I eligible to donate?' }))
    expect(screen.queryByRole('list', { name: 'Quick actions' })).toBeNull()
    fireEvent.change(screen.getByPlaceholderText('Age (years)'), { target: { value: '25' } })
    fireEvent.change(screen.getByPlaceholderText('Weight (kg)'), { target: { value: '62' } })
    fireEvent.click(screen.getByRole('button', { name: 'See my result' }))
    expect(screen.getByText(/you may be able to donate/i)).toBeTruthy()
    expect(pills()).toEqual(['How often can I donate?', 'How do I get ready to donate?', 'More options'])

    // "More options" brings the list back once, not after every answer.
    fireEvent.click(screen.getByRole('button', { name: 'More options' }))
    expect(actionRows()).toHaveLength(4)
    fireEvent.click(screen.getByRole('button', { name: 'How does B Connect work?' }))
    expect(screen.queryByRole('list', { name: 'Quick actions' })).toBeNull()
    expect(pills()).toEqual(['How do I send a request?', 'What happens after a donor accepts?', 'More options'])

    // A website how-to, answered locally, with a button to the page.
    fireEvent.click(screen.getByRole('button', { name: 'How do I send a request?' }))
    expect(screen.getByText(/pick up to 3 matching donors/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Take me there' }))
    expect(path()).toBe('/request-blood')

    // Request card (typed label), validation, review, then the signed-out notice.
    type('Request blood')
    expect(screen.queryByPlaceholderText(/phone/i)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Review request' }))
    expect(screen.getByRole('alert').textContent).toMatch(/valid blood group/i)
    fireEvent.click(screen.getByRole('button', { name: 'O+' }))
    fireEvent.change(screen.getByPlaceholderText(/city or district/i), { target: { value: 'Chennai' } })
    fireEvent.change(screen.getByPlaceholderText(/hospital name/i), { target: { value: 'Apollo Hospitals' } })
    fireEvent.click(screen.getByRole('button', { name: 'Review request' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }))
    await waitFor(() => {
      expect(screen.getByText(/Please sign in to send requests to donors/)).toBeTruthy()
    })

    // Blood banks.
    fireEvent.click(screen.getByRole('button', { name: 'Nearby blood banks' }))
    fireEvent.change(await screen.findByPlaceholderText(/city, district or 6-digit pin/i), { target: { value: '600003' } })
    fireEvent.click(screen.getByRole('button', { name: /^find$/i }))
    expect(screen.getByText('Rajiv Gandhi Government General Hospital')).toBeTruthy()
    expect(screen.getByText(/Call before you go/)).toBeTruthy()
  })

  it('answers a typed website how-to locally with "Take me there"', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderChatbot(signedIn())
    await openAssistant()
    type('How do I delete my account?')
    expect(screen.getByText('How do I delete my account?')).toBeTruthy()
    expect(screen.getByText(/delete your account/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Take me there' }))
    expect(path()).toBe('/settings')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('lists the reasons in Tamil when the check says to wait', async () => {
    window.localStorage.setItem('bconnect-language', 'ta')
    renderChatbot()
    // The Tamil dictionary is downloaded when Tamil is chosen.
    fireEvent.click(await screen.findByRole('button', { name: 'B Connect Assist-ஐத் திற' }))
    await screen.findByRole('dialog', { name: 'B Connect Assist' }, { timeout: 4000 })
    fireEvent.click(screen.getByText('நான் இரத்த தானம் செய்ய தகுதியானவரா?'))
    fireEvent.change(screen.getByPlaceholderText('வயது'), { target: { value: '16' } })
    fireEvent.change(screen.getByPlaceholderText('எடை (கிலோ)'), { target: { value: '60' } })
    fireEvent.click(screen.getByRole('button', { name: 'என் முடிவைப் பார்' }))
    expect(screen.getByText(/18 முதல் 65 வயதுக்குள்/)).toBeTruthy()
  })

  it('re-renders earlier answers and pills in Tamil when the language changes', async () => {
    renderChatbot()
    await openAssistant()
    type('How often can I donate?')
    expect(screen.getByText(/3 months \(men\)/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /change language/i }))
    // The answer given in English is now shown in Tamil, and so are the pills.
    expect(await screen.findByText(/3 மாதங்கள் \(ஆண்கள்\)/)).toBeTruthy()
    expect(screen.queryByText(/3 months \(men\)/)).toBeNull()
    expect(screen.getByRole('button', { name: 'தானத்திற்கு எப்படித் தயாராவது?' })).toBeTruthy()
    expect(screen.getByText('எத்தனை நாட்களுக்கு ஒருமுறை தானம் செய்யலாம்?')).toBeTruthy()
    expect(screen.getByRole('dialog', { name: 'B Connect Assist' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'மொழியை English ஆக மாற்று' }).textContent).toBe('English')
  })

  it('shows emergency validation in Tamil, marks the field and moves focus to it', async () => {
    window.localStorage.setItem('bconnect-language', 'ta')
    renderChatbot()
    fireEvent.click(await screen.findByRole('button', { name: 'B Connect Assist-ஐத் திற' }))
    await screen.findByRole('dialog', { name: 'B Connect Assist' }, { timeout: 4000 })
    // The Tamil label typed in opens the request card.
    type('இரத்தம் தேவை', 'உங்கள் கேள்வி')
    fireEvent.click(screen.getByRole('button', { name: 'O+' }))
    fireEvent.change(screen.getByLabelText('நகரம் / மாவட்டம்'), { target: { value: 'C' } })
    fireEvent.click(screen.getByRole('button', { name: 'கோரிக்கையைச் சரிபார்' }))
    const city = screen.getByLabelText('நகரம் / மாவட்டம்')
    expect(screen.getByRole('alert').textContent).toBe('சரியான நகரம் அல்லது மாவட்டத்தை உள்ளிடவும் (2–80 எழுத்துகள்).')
    expect(city.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(city)
  })
})
