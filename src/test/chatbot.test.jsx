// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, within } from '@testing-library/react'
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
import { QUESTIONS } from '../lib/chatFlows.js'

vi.mock('../lib/supabaseClient.js', () => ({ isSupabaseConfigured: false, supabase: {} }))

// Load the lazy panel once up front so each test's first open is quick.
beforeAll(() => import('../components/chat/ChatPanel.jsx'))

function CurrentPath() {
  const { pathname, search } = useLocation()
  return <output data-testid="path">{pathname + search}</output>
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
const replies = () => within(screen.getByRole('list', { name: 'Quick replies' })).getAllByRole('button').map((b) => b.textContent)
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
      ...Object.values(content.FLOW_TEXT),
      ...Object.values(content.SAFETY_TEXT),
      ...Object.values(QUESTIONS).flatMap((q) => q.replies.filter((reply) => /[a-z]/i.test(reply) && !reply.includes('+') && !reply.includes('-'))),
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

  it('checks eligibility one question at a time, with quick replies, then shows follow-ups', async () => {
    renderChatbot()
    await openAssistant()

    fireEvent.click(screen.getByRole('button', { name: 'Am I eligible to donate?' }))
    expect(screen.queryByRole('list', { name: 'Quick actions' })).toBeNull()
    expect(screen.getByText(/When did you last give blood\?/)).toBeTruthy()
    expect(replies()).toEqual(['Never donated before', 'Less than 3 months ago', '3 to 4 months ago', 'More than 4 months ago'])
    // No form fields: the answers are typed or tapped in the chat.
    expect(screen.queryByPlaceholderText(/age|weight/i)).toBeNull()

    type('about 2 years ago')
    expect(screen.getByText('How old are you?')).toBeTruthy()
    type('not sure')
    expect(screen.getByText('Sorry, I didn’t catch that. How old are you?')).toBeTruthy()
    type('25')
    type('62 kg')
    expect(replies()).toEqual(['Yes', 'No'])
    fireEvent.click(screen.getByRole('button', { name: 'No' }))
    expect(screen.getByText(/you may be able to donate/i)).toBeTruthy()
    expect(pills()).toEqual(['Nearby blood banks', 'How do I get ready to donate?', 'More options'])

    // "More options" brings the list back once, not after every answer.
    fireEvent.click(screen.getByRole('button', { name: 'More options' }))
    expect(actionRows()).toHaveLength(4)
    fireEvent.click(screen.getByRole('button', { name: 'How does B Connect work?' }))
    expect(screen.queryByRole('list', { name: 'Quick actions' })).toBeNull()
    expect(pills()).toEqual(['How do I send a request?', 'What happens after a donor accepts?', 'More options'])

    // A website how-to is a small card of steps with a button to the page.
    fireEvent.click(screen.getByRole('button', { name: 'How do I send a request?' }))
    expect(screen.getByText(/pick the matching donors you want to ask/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Take me there' }))
    expect(path()).toBe('/request-blood')

    // Signed out, a request asks the visitor to sign in first.
    type('Request blood')
    expect(screen.getByText(/Please sign in to send requests to donors/)).toBeTruthy()
    expect(pills()).toEqual(['Sign in or create an account', 'Nearby blood banks', 'More options'])

    // Blood banks.
    fireEvent.click(screen.getByRole('button', { name: 'Nearby blood banks' }))
    fireEvent.change(await screen.findByPlaceholderText(/city, district or 6-digit pin/i), { target: { value: '600003' } })
    fireEvent.click(screen.getByRole('button', { name: /^find$/i }))
    expect(screen.getByText('Rajiv Gandhi Government General Hospital')).toBeTruthy()
    expect(screen.getByText(/Call before you go/)).toBeTruthy()
  })

  it('says how long to wait after a recent donation, by sex', async () => {
    renderChatbot()
    await openAssistant()
    type('did i can give blood')
    type('2 months ago')
    // 60 days: 30 more for men, 60 more for women.
    expect(screen.getByText('It’s a bit too soon. Men can give again in about 5 weeks, women in about 9 weeks.')).toBeTruthy()

    type('Can I give blood?')
    fireEvent.click(screen.getByRole('button', { name: '3 to 4 months ago' }))
    expect(screen.getByText(/Are you a man or a woman\?/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Woman' }))
    expect(screen.getByText(/Women need 4 months between donations, so wait about 3 more weeks/)).toBeTruthy()

    type('Can I donate?')
    fireEvent.click(screen.getByRole('button', { name: 'More than 4 months ago' }))
    type('70')
    expect(screen.getByText('Donors usually need to be 18 to 65 years old.')).toBeTruthy()
  })

  it('sends a health risk to a doctor and an emergency to 108 or 112', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderChatbot()
    await openAssistant()

    // A "yes" to the health question ends the check with the doctor note.
    fireEvent.click(screen.getByRole('button', { name: 'Am I eligible to donate?' }))
    fireEvent.click(screen.getByRole('button', { name: 'Never donated before' }))
    type('30')
    type('70')
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }))
    const doctor = screen.getByRole('note', { name: 'Talk to a doctor' })
    expect(doctor.textContent).toMatch(/talk to a doctor/i)
    expect(within(doctor).getByRole('link', { name: 'Call 108' }).getAttribute('href')).toBe('tel:108')

    // A medical answer in the middle of the questions also goes to a doctor.
    type('Can I donate?')
    type('I take blood pressure tablets')
    expect(screen.getAllByRole('note', { name: 'Talk to a doctor' })).toHaveLength(2)

    // Danger comes first, wherever the chat is.
    type('Am I eligible to donate?')
    type('my father collapsed and is not breathing')
    const emergency = screen.getByRole('note', { name: 'Emergency' })
    expect(emergency.textContent).toMatch(/Call 108 for an ambulance or 112 now/)
    expect(within(emergency).getByRole('link', { name: 'Call 112' }).getAttribute('href')).toBe('tel:112')
    // The questions stopped: a number now is not taken as an answer.
    type('stop')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('stops the questions on "stop" and leaves them for a new question', async () => {
    renderChatbot()
    await openAssistant()
    type('Am I eligible to donate?')
    type('stop')
    expect(screen.getByText('Okay, stopped. Ask me anything else.')).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'Quick replies' })).toBeNull()

    type('Am I eligible to donate?')
    type('How often can I donate?')
    expect(screen.getByText(/3 months \(men\)/)).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'Quick replies' })).toBeNull()
  })

  it('does what a typed message asks: find donors, open a page, change language', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderChatbot(signedIn())
    await openAssistant()
    type('find B+ donors in trichy')
    expect(path()).toBe('/find-blood?group=B%2B&city=Tiruchirappalli')
    expect(screen.getByText('Opening Find blood.')).toBeTruthy()
    type('open settings')
    expect(path()).toBe('/settings')
    type('please reply in tamil')
    expect(await screen.findByText('சரி, மொழி மாற்றப்பட்டது.')).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('asks only what is missing for a request and shows one card to check before sending', async () => {
    renderChatbot(signedIn({ donors: [{ id: 'd1', name: 'Ravi M', blood_group: 'O+', city: 'Chennai', availability: 'Available' }] }))
    await openAssistant()
    type('My father needs O+ blood in Chennai')
    // Blood group and city came from the message, so the hospital is asked next.
    expect(screen.getByText(/If a life is at risk, call 112 or 108 first\. Which hospital or blood bank\?/)).toBeTruthy()
    expect(replies().length).toBeGreaterThan(0)
    type('Apollo Hospitals')
    type('12')
    expect(screen.getByText(/Enter number of units between 1 and 10\. How many units are needed\?/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '2' }))
    type('urgent')
    const card = screen.getByRole('group', { name: 'Check your request' })
    expect(card.textContent).toContain('Apollo Hospitals')
    expect(card.textContent).toContain('Urgent (within 6 hours)')
    expect(card.textContent).toMatch(/send it to the 1 best-matching donors/)
    expect(card.textContent).not.toContain('9800000001')
    // Nothing is sent until the person taps Send; Cancel keeps it unsent.
    expect(screen.queryByRole('list', { name: 'Suggested questions' })).toBeNull()
    fireEvent.click(within(card).getByRole('button', { name: 'Cancel' }))
    expect(card.textContent).toContain('Not sent.')
    expect(screen.getByText('Okay, I won’t send it.')).toBeTruthy()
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

  it('asks the eligibility questions in Tamil and answers in Tamil', async () => {
    window.localStorage.setItem('bconnect-language', 'ta')
    renderChatbot()
    // The Tamil dictionary is downloaded when Tamil is chosen.
    fireEvent.click(await screen.findByRole('button', { name: 'B Connect Assist-ஐத் திற' }))
    await screen.findByRole('dialog', { name: 'B Connect Assist' }, { timeout: 4000 })
    fireEvent.click(screen.getByText('நான் இரத்த தானம் செய்ய தகுதியானவரா?'))
    expect(screen.getByText(/கடைசியாக எப்போது இரத்த தானம் செய்தீர்கள்\?/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'இதற்கு முன் தானம் செய்ததில்லை' }))
    expect(screen.getByText('உங்கள் வயது என்ன?')).toBeTruthy()
    type('16', 'உங்கள் கேள்வி')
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

  it('re-asks a request question in Tamil with the reason when the answer is not valid', async () => {
    window.localStorage.setItem('bconnect-language', 'ta')
    renderChatbot(signedIn())
    fireEvent.click(await screen.findByRole('button', { name: 'B Connect Assist-ஐத் திற' }))
    await screen.findByRole('dialog', { name: 'B Connect Assist' }, { timeout: 4000 })
    // The Tamil label typed in starts the request questions.
    type('இரத்தம் தேவை', 'உங்கள் கேள்வி')
    expect(screen.getByText(/நோயாளிக்கு எந்த இரத்த வகை தேவை\?/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'O+' }))
    // The profile city is offered as a quick reply.
    expect(within(screen.getByRole('list', { name: 'விரைவுப் பதில்கள்' })).getByRole('button').textContent).toBe('Chennai')
    type('C', 'உங்கள் கேள்வி')
    expect(screen.getByText('சரியான நகரம் அல்லது மாவட்டத்தை உள்ளிடவும் (2–80 எழுத்துகள்). நோயாளி எந்த நகரத்தில் இருக்கிறார்?')).toBeTruthy()
  })
})
