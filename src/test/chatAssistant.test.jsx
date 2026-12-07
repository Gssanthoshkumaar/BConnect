// @vitest-environment jsdom
// Privacy, cost and failure handling of B Connect Assist.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import axe from 'axe-core'
import { AuthContext } from '../lib/auth.js'
import LanguageProvider from '../components/LanguageProvider.jsx'
import ChatBot from '../components/ChatBot.jsx'
import { supabase } from '../lib/supabaseClient.js'
import { buildHistory, buildRequestNote, submitEmergencyBloodRequest } from '../lib/chatbotApi.js'
import { chatStorageKey } from '../lib/useChatHistory.js'

vi.mock('../lib/supabaseClient.js', () => ({ isSupabaseConfigured: true, supabase: { rpc: vi.fn() } }))

// Load the lazy panel once up front so each test's first open is quick.
beforeAll(() => import('../components/chat/ChatPanel.jsx'))

const PHONE = '+919800000001'
const donors = [
  { id: 'd1', name: 'Ravi M', blood_group: 'O+', city: 'Chennai', availability: 'Available', verified: true },
  { id: 'd2', name: 'Meena S', blood_group: 'O-', city: 'Chennai', availability: 'Available', verified: false },
  { id: 'd3', name: 'Kumar P', blood_group: 'O+', city: 'Madurai', availability: 'Available', verified: false },
]
const form = { bloodGroup: 'O+', city: 'Chennai', hospitalName: 'Apollo Hospitals', units: '1', urgency: 'Urgent (within 6 hours)' }

function auth(userId, overrides = {}) {
  return {
    user: userId ? { id: userId } : null,
    session: userId ? { access_token: `token-${userId}`, user: { id: userId } } : null,
    profile: userId ? { id: userId, full_name: 'Kabilan V', blood_group: 'O+', date_of_birth: '1995-01-01', city: 'Chennai', phone_number: PHONE } : null,
    donors: [],
    requests: [],
    notifications: [],
    refreshData: vi.fn(),
    refreshRequests: vi.fn(),
    ...overrides,
  }
}

function tree(value, route = '/') {
  return (
    <LanguageProvider>
      <AuthContext.Provider value={value}>
        <MemoryRouter initialEntries={[route]}>
          <ChatBot />
        </MemoryRouter>
      </AuthContext.Provider>
    </LanguageProvider>
  )
}

async function openAssistant() {
  fireEvent.click(screen.getByRole('button', { name: /open b connect assist/i }))
  // The first open downloads the panel module, which can be slow on a busy machine.
  return screen.findByRole('dialog', { name: 'B Connect Assist' }, { timeout: 4000 })
}

async function violations(container) {
  // jsdom cannot compute layout, so colour contrast is checked in the browser instead.
  const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}

const storedChatKeys = () => Object.keys(window.localStorage).filter((k) => k.startsWith('bconnect_ai_chat_v3:')).sort()

function ask(text) {
  fireEvent.change(screen.getByLabelText('Your question'), { target: { value: text } })
  fireEvent.submit(screen.getByLabelText('Your question').closest('form'))
}

// The answer has arrived when the hidden "typing" status is empty again.
const typingStatus = () => screen.getAllByRole('status').find((el) => el.closest('[role="dialog"]'))
const answered = () => waitFor(() => expect(typingStatus().textContent).toBe(''))
const pills = () => within(screen.getByRole('list', { name: 'Suggested questions' })).getAllByRole('button').map((b) => b.textContent)

const reply = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

let fetchMock
beforeEach(() => {
  window.localStorage.clear()
  supabase.rpc.mockReset()
  fetchMock = vi.fn(async () => reply({ answer: 'An answer.', suggestions: ['donation_gap', 'not_a_real_id'] }))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('emergency requests from the assistant', () => {
  it('never puts the phone number or a case note in the message donors see', async () => {
    supabase.rpc.mockImplementation(async (name, args) => ({ data: { id: `req-${args.p_donor_id}`, status: 'PENDING' }, error: null }))
    const res = await submitEmergencyBloodRequest(
      { ...form, contactInfo: PHONE, verificationNote: 'ICU bed 4, case 778' },
      { user: { id: 'me' }, donors, accessToken: 'tok', client: supabase, configured: true },
    )
    expect(res.mode).toBe('submitted')
    expect(supabase.rpc).toHaveBeenCalledTimes(3)
    for (const [, args] of supabase.rpc.mock.calls) {
      expect(args.p_message).toBe(buildRequestNote(form.urgency))
      expect(args.p_message).not.toMatch(/\+?91|9800000001|verification|ICU|case/i)
    }
  })

  it('reports partial success, keeps the sent ones and alerts only after a success', async () => {
    supabase.rpc.mockImplementation(async (name, args) => (
      args.p_donor_id === 'd2'
        ? { data: null, error: { message: 'You already have 3 requests waiting.', code: 'P0001' } }
        : { data: { id: `req-${args.p_donor_id}`, status: 'PENDING' }, error: null }
    ))
    const res = await submitEmergencyBloodRequest(form, { user: { id: 'me' }, donors, accessToken: 'tok', client: supabase, configured: true })
    expect(res.mode).toBe('submitted')
    expect(res.submittedRequests.map((r) => r.id)).toEqual(['req-d1', 'req-d3'])
    expect(res.failures).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/emergency-notify')
    expect(init.headers.Authorization).toBe('Bearer tok')
    expect(JSON.parse(init.body)).toEqual({ bloodGroup: 'O+', city: 'Chennai', hospitalName: 'Apollo Hospitals', units: 1 })
  })

  // Regression: the assistant asked a donor the member already had an open
  // request with, and the database refused it, so the send showed an error.
  it('skips donors already asked and asks at most the 5 best matches', async () => {
    supabase.rpc.mockImplementation(async (name, args) => ({ data: { id: `req-${args.p_donor_id}`, status: 'PENDING' }, error: null }))
    const pool = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, name: `Pool ${i}`, blood_group: 'O+', city: 'Chennai', availability: 'Available', verified: false }))
    const requests = [{ id: 'r0', requester_id: 'me', donor_id: 'p0', status: 'PENDING' }, { id: 'r1', requester_id: 'me', donor_id: 'p1', status: 'DECLINED' }]
    const res = await submitEmergencyBloodRequest(form, { user: { id: 'me' }, donors: pool, requests, accessToken: 'tok', client: supabase, configured: true })
    const asked = supabase.rpc.mock.calls.map(([, args]) => args.p_donor_id)
    expect(asked).toEqual(['p1', 'p2', 'p3', 'p4', 'p5'])
    expect(res.failures).toHaveLength(0)
  })

  it('does not send the coordinator alert when every request failed', async () => {
    supabase.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    const res = await submitEmergencyBloodRequest(form, { user: { id: 'me' }, donors, accessToken: 'tok', client: supabase, configured: true })
    expect(res.mode).toBe('failed')
    expect(res.failures).toHaveLength(3)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows partial failures with a friendly message, never the raw error, and tracks status from requests', async () => {
    supabase.rpc.mockImplementation(async (name, args) => (
      args.p_donor_id === 'd2'
        ? { data: null, error: { message: 'duplicate key value violates unique constraint "idx_internal"', code: 'XX000' } }
        : { data: { id: `req-${args.p_donor_id}`, status: 'PENDING' }, error: null }
    ))
    const value = auth('me', { donors })
    const { rerender } = render(tree(value))
    await openAssistant()
    fireEvent.click(screen.getByRole('button', { name: 'Request blood' }))
    // One question at a time, with quick replies; never a phone number.
    fireEvent.click(screen.getByRole('button', { name: 'O+' }))
    // The profile city is offered, never filled in silently.
    fireEvent.click(screen.getByRole('button', { name: 'Chennai' }))
    ask('Apollo Hospitals')
    fireEvent.click(screen.getByRole('button', { name: '1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Urgent (within 6 hours)' }))
    expect(screen.queryByText(PHONE)).toBeNull()
    expect(supabase.rpc).not.toHaveBeenCalled()
    const card = screen.getByRole('group', { name: 'Check your request' })
    expect(card.textContent).toMatch(/send it to the 3 best-matching donors/)
    fireEvent.click(within(card).getByRole('button', { name: 'Send request' }))

    await screen.findByText(/1 of 3 could not be sent/)
    expect(screen.queryByText(/duplicate key|idx_internal/)).toBeNull()
    expect(value.refreshRequests).toHaveBeenCalled()
    expect(card.textContent).toContain('Sent.')
    expect(screen.getAllByText('Waiting')).toHaveLength(2)

    // A donor accepts: the status comes from AuthContext's requests.
    rerender(tree({ ...value, requests: [{ id: 'req-d1', requester_id: 'me', status: 'ACCEPTED' }] }))
    expect(screen.getByText('Accepted')).toBeTruthy()
    expect(screen.getAllByText('Waiting')).toHaveLength(1)
  })

  it('keeps the card and shows a friendly error when nothing could be sent', async () => {
    supabase.rpc.mockResolvedValue({ data: null, error: { message: 'You can send at most 50 requests a day.', code: 'P0001' } })
    render(tree(auth('me', { donors })))
    await openAssistant()
    // A plain sentence fills in what it can.
    ask('My sister needs O+ blood in Chennai')
    ask('Apollo Hospitals')
    ask('2 units')
    ask('right now')
    const card = screen.getByRole('group', { name: 'Check your request' })
    expect(card.textContent).toContain('Immediate (within 2 hours)')
    fireEvent.click(within(card).getByRole('button', { name: 'Send request' }))
    expect((await screen.findByRole('alert')).textContent).toBe('You can send at most 50 requests a day.')
    expect(within(card).getByRole('button', { name: 'Send request' })).toBeTruthy()
  })

  it('asks a donor only once: donors with an open request are not asked again', async () => {
    render(tree(auth('me', { donors, requests: [{ id: 'r1', requester_id: 'me', donor_id: 'd1', status: 'PENDING' }] })))
    await openAssistant()
    ask('Need O+ blood in Chennai')
    ask('Apollo Hospitals')
    ask('1')
    ask('today')
    expect(screen.getByRole('group', { name: 'Check your request' }).textContent).toMatch(/send it to the 2 best-matching donors/)
  })
})

describe('chat history and the server assistant', () => {
  it('never shows one account’s conversation to another', async () => {
    const { rerender } = render(tree(auth('alice')))
    await openAssistant()
    ask('How often can I donate?')
    expect(screen.getByText(/3 months \(men\)/)).toBeTruthy()
    expect(window.localStorage.getItem(chatStorageKey('alice'))).toContain('"answer":"donation_gap"')

    // Switching straight to another account keeps each one's own chat.
    rerender(tree(auth('bob')))
    expect(screen.queryByText(/3 months \(men\)/)).toBeNull()
    expect(window.localStorage.getItem(chatStorageKey('bob')) || '').not.toContain('donation_gap')
    rerender(tree(auth('alice')))
    expect(screen.getByText(/3 months \(men\)/)).toBeTruthy()
  })

  it('deletes the stored chat and clears the screen when the person signs out', async () => {
    const { rerender } = render(tree(auth('alice')))
    await openAssistant()
    ask('How often can I donate?')
    expect(storedChatKeys()).toEqual([chatStorageKey('alice')])

    rerender(tree(auth(null)))
    expect(storedChatKeys()).toEqual([])
    expect(screen.queryByText(/3 months \(men\)/)).toBeNull()
    // Signed out: a fresh chat, kept in memory only.
    ask('How do I get ready to donate?')
    expect(screen.getByText(/photo ID/)).toBeTruthy()
    expect(storedChatKeys()).toEqual([])

    // Signing back in starts fresh: nothing was left on the device.
    rerender(tree(auth('alice')))
    expect(screen.queryByText(/3 months \(men\)/)).toBeNull()
  })

  it('deletes the stored chat on sign-out even if the assistant was never opened', () => {
    window.localStorage.setItem(chatStorageKey('alice'), JSON.stringify([{ role: 'user', text: 'private question' }]))
    window.localStorage.setItem(chatStorageKey('carol'), JSON.stringify([{ role: 'user', text: 'other account' }]))
    const { rerender } = render(tree(auth('alice')))
    expect(storedChatKeys()).toEqual([chatStorageKey('alice'), chatStorageKey('carol')])
    rerender(tree(auth(null)))
    // Only the account that signed out is forgotten.
    expect(storedChatKeys()).toEqual([chatStorageKey('carol')])
  })

  it('caps the stored conversation', async () => {
    render(tree(auth('alice')))
    await openAssistant()
    // An exact chip label typed in is answered locally (two messages each).
    for (let i = 0; i < 30; i += 1) ask('How often can I donate?')
    expect(fetchMock).not.toHaveBeenCalled()
    const stored = JSON.parse(window.localStorage.getItem(chatStorageKey('alice')))
    expect(stored.length).toBeLessThanOrEqual(40)
  })

  it('answers the fixed options and website how-tos locally without calling the server', async () => {
    render(tree(auth('alice')))
    await openAssistant()
    ask('How often can I donate?')
    fireEvent.click(screen.getByRole('button', { name: 'How do I get ready to donate?' }))
    expect(screen.getByText(/photo ID/)).toBeTruthy()
    ask('How does B Connect work?')
    expect(screen.getByText(/send your request straight to them/)).toBeTruthy()
    ask('How do I turn on two-step verification')
    expect(screen.getByText(/authenticator app/)).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('asks the server with the session token and at most 4 short turns of history', async () => {
    fetchMock.mockImplementation(async () => reply({ answer: 'A'.repeat(790), suggestions: ['blood_banks', 'bogus'] }))
    render(tree(auth('alice')))
    await openAssistant()
    // A local chip answer must never be sent as history.
    ask('How often can I donate?')
    for (const q of ['First question?', 'Second question?', 'Q'.repeat(700)]) {
      ask(q)
      await answered()
    }
    // A health question gets a general answer and always the doctor note.
    ask('Am I eligible after malaria?')
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4))

    const [url, init] = fetchMock.mock.calls[3]
    expect(url).toBe('/api/chatbot')
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe('Bearer token-alice')
    const body = JSON.parse(init.body)
    expect(body.message).toBe('Am I eligible after malaria?')
    expect(body.language).toBe('en')
    expect(body.history.length).toBeLessThanOrEqual(4)
    expect(body.history.reduce((n, t) => n + t.text.length, 0)).toBeLessThanOrEqual(2000)
    expect(body.history.every((t) => ['user', 'bot'].includes(t.role))).toBe(true)
    expect(JSON.stringify(body.history)).not.toContain('3 months')
    // Unknown suggestion ids are ignored; known ones become local pills.
    expect(await screen.findByRole('button', { name: 'Nearby blood banks' })).toBeTruthy()
    expect(screen.queryByText('bogus')).toBeNull()
    expect(pills()).toEqual(['Nearby blood banks', 'More options'])
    expect(screen.getByRole('note', { name: 'Talk to a doctor' })).toBeTruthy()
  })

  it('shows an action the server offers as a button and runs it only when tapped', async () => {
    fetchMock.mockImplementation(async () => reply({
      answer: 'I can show you donors.',
      suggestions: [],
      action: { id: 'find_donors', bloodGroup: 'A+', city: 'Madurai' },
    }))
    render(tree(auth('alice')))
    await openAssistant()
    ask('Who could help my uncle?')
    const button = await screen.findByRole('button', { name: /Find donors · A\+ · Madurai/ })
    expect(screen.queryByText('Opening Find blood.')).toBeNull()
    fireEvent.click(button)
    expect(screen.getByText('Opening Find blood.')).toBeTruthy()
  })

  it('answers an emergency locally, before anything else', async () => {
    render(tree(auth('alice')))
    await openAssistant()
    ask('There was an accident and he is bleeding a lot')
    expect(screen.getByRole('note', { name: 'Emergency' })).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends only the question, language, history and page name: nothing personal', async () => {
    render(tree(auth('alice'), '/find-blood'))
    await openAssistant()
    ask('Can I donate after a cold?')
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(Object.keys(body).sort()).toEqual(['history', 'language', 'message', 'page'])
    expect(body.page).toBe('find_blood')
    // The greeting uses the first name, but it never leaves the browser.
    expect(screen.getByText(/^Hi Kabilan,/)).toBeTruthy()
    expect(JSON.stringify(body)).not.toMatch(/Kabilan|Chennai|9800000001|alice/)
    await answered()
    // Nor is it stored with the conversation.
    expect(window.localStorage.getItem(chatStorageKey('alice'))).not.toMatch(/Kabilan|9800000001/)
  })

  it('shows at most 2 follow-ups after an answer, then "More options"', async () => {
    fetchMock.mockImplementation(async () => reply({ answer: 'Here you go.', suggestions: ['open_settings', 'blood_banks', 'eligibility', 'find_donors'] }))
    render(tree(auth('alice')))
    await openAssistant()
    ask('Where can I see my settings?')
    expect(await screen.findByText('Here you go.')).toBeTruthy()
    expect(pills()).toEqual(['Open Settings', 'Nearby blood banks', 'More options'])
    // The welcome list is not repeated after each answer.
    expect(screen.queryByRole('list', { name: 'Quick actions' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'More options' }))
    expect(within(screen.getByRole('list', { name: 'Quick actions' })).getAllByRole('button').length).toBeLessThanOrEqual(4)
  })

  it('sends one request for a double submit', async () => {
    let resolve
    fetchMock.mockImplementation(() => new Promise((r) => { resolve = r }))
    render(tree(auth('alice')))
    await openAssistant()
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'Can O- give to A+?' } })
    const formEl = screen.getByLabelText('Your question').closest('form')
    fireEvent.submit(formEl)
    // Even with text in the box again, a second send waits for the first answer.
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'Can O- give to A+?' } })
    fireEvent.submit(formEl)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await act(async () => resolve(reply({ answer: 'Yes.', suggestions: [] })))
    expect(await screen.findByText('Yes.')).toBeTruthy()
  })

  it('asks a signed-out visitor to sign in without calling the server', async () => {
    render(tree(auth(null)))
    await openAssistant()
    ask('Can I donate after a cold?')
    expect(await screen.findByText(/Please sign in to ask your own questions/)).toBeTruthy()
    expect(pills()).toEqual(['Sign in or create an account', 'More options'])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows the fixed messages for 401, 429 and server errors', async () => {
    render(tree(auth('alice')))
    await openAssistant()
    fetchMock.mockResolvedValueOnce(reply({ error: 'x' }, 401))
    ask('one?')
    expect(await screen.findByText(/Please sign in to ask your own questions/)).toBeTruthy()
    fetchMock.mockResolvedValueOnce(reply({ error: 'x' }, 429))
    ask('two?')
    expect(await screen.findByText(/asked a lot of questions/)).toBeTruthy()
    fetchMock.mockResolvedValueOnce(reply({ error: 'Gemini quota exceeded' }, 500))
    ask('three?')
    expect(await screen.findByText(/I can’t answer that right now/)).toBeTruthy()
    expect(screen.queryByText(/Gemini quota/)).toBeNull()
  })

  it('builds history from typed turns only', () => {
    const history = buildHistory([
      { role: 'bot', kind: 'welcome' },
      { role: 'user', text: 'Hi', freeText: true },
      { role: 'bot', text: 'Eligible!', suggestions: [] },
      { role: 'bot', text: 'Hello', freeText: true },
      ...Array.from({ length: 6 }, (_, i) => ({ role: i % 2 ? 'bot' : 'user', text: String(i).repeat(600), freeText: true })),
    ])
    expect(history.length).toBeLessThanOrEqual(4)
    expect(history.reduce((n, t) => n + t.text.length, 0)).toBeLessThanOrEqual(2000)
    expect(history.at(-1).text).toBe('5'.repeat(600))
    expect(JSON.stringify(history)).not.toContain('Eligible')
  })
})

describe('assistant accessibility', () => {
  it('has no axe violations with the panel open, in each card and after an error', async () => {
    const { container } = render(tree(auth('me', { donors })))
    const dialog = await openAssistant()
    expect(dialog.hasAttribute('aria-modal')).toBe(false)
    expect(screen.getByRole('log').getAttribute('aria-live')).toBe('polite')
    expect(await violations(container)).toEqual([])

    // The eligibility questions, a re-asked question and the doctor note.
    fireEvent.click(screen.getByRole('button', { name: 'Am I eligible to donate?' }))
    fireEvent.click(screen.getByRole('button', { name: 'Never donated before' }))
    ask('not sure')
    expect(await violations(container)).toEqual([])
    ask('30')
    ask('70')
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }))
    expect(await violations(container)).toEqual([])

    // The request questions and the card to check.
    fireEvent.click(screen.getByRole('button', { name: 'More options' }))
    fireEvent.click(screen.getByRole('button', { name: 'Request blood' }))
    expect(await violations(container)).toEqual([])
    ask('O+')
    ask('Chennai')
    ask('Apollo Hospitals')
    ask('1')
    ask('today')
    expect(screen.getByRole('group', { name: 'Check your request' })).toBeTruthy()
    expect(await violations(container)).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    // The emergency note.
    ask('my friend fainted')
    expect(await violations(container)).toEqual([])

    fireEvent.click(screen.getByRole('button', { name: 'More options' }))
    fireEvent.click(screen.getByRole('button', { name: 'Nearby blood banks' }))
    fireEvent.change(await screen.findByLabelText('City, district or PIN code'), { target: { value: '600003' } })
    fireEvent.click(screen.getByRole('button', { name: /^find$/i }))
    expect(await violations(container)).toEqual([])

    fireEvent.click(screen.getByRole('button', { name: 'Close blood banks' }))
    ask('How do I send a request?')
    expect(screen.getByRole('button', { name: 'Take me there' })).toBeTruthy()
    expect(await violations(container)).toEqual([])
  })

  it('gives every button in the panel a name and a 44px target', async () => {
    render(tree(auth('me')))
    const dialog = await openAssistant()
    for (const button of dialog.querySelectorAll('button')) {
      expect(button.getAttribute('aria-label') || button.textContent.trim()).not.toBe('')
      expect(button.className).toMatch(/\b(min-h-11|h-11|h-14)\b/)
    }
    fireEvent.click(screen.getByRole('button', { name: 'Request blood' }))
    for (const button of dialog.querySelectorAll('button')) {
      expect(button.getAttribute('aria-label') || button.textContent.trim()).not.toBe('')
      expect(button.className).toMatch(/\b(min-h-11|h-11|h-14)\b/)
    }
  })

  it('announces typing once through a status region', async () => {
    let resolve
    fetchMock.mockImplementation(() => new Promise((r) => { resolve = r }))
    render(tree(auth('alice')))
    await openAssistant()
    const status = typingStatus()
    expect(status.textContent).toBe('')
    ask('Can I donate after a cold?')
    expect(status.textContent).toBe('The assistant is typing')
    await act(async () => resolve(reply({ answer: 'Usually after you feel well.', suggestions: [] })))
    expect(status.textContent).toBe('')
  })
})
