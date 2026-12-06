// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import App from '../App.jsx'
import { alertToastText } from '../lib/alertText.js'
import { makeTranslator } from '../lib/i18n.js'
import tamilDictionary from '../data/i18n/ta/index.js'

// App is tested with its data hook and heavy children replaced, to check only
// what App itself decides: which alert text is shown and when the assistant
// is rendered.
const mocks = vi.hoisted(() => ({ data: null, chatbotCrashes: false }))
vi.mock('../lib/supabaseClient.js', () => ({ isSupabaseConfigured: true, supabase: {} }))
vi.mock('../lib/useAppData', () => ({ useAppData: () => mocks.data }))
vi.mock('../lib/useLocationSetting', () => ({
  useLocationSetting: () => ({ showLocationModal: false, locationStatus: null, locationInfo: null, detectLocation: () => {}, closeLocationModal: () => {}, disableLocation: () => {}, openLocationModal: () => {} }),
}))
vi.mock('../components/AppRoutes', () => ({ default: () => <h1>Routes</h1> }))
vi.mock('../components/TwoStepPrompt', () => ({ default: () => <h1>Two-step code</h1> }))
vi.mock('../components/ChatBot', () => ({
  default: function ChatBotStub() {
    if (mocks.chatbotCrashes) throw new Error('assistant crashed')
    return <aside aria-label="Assistant">Assistant</aside>
  },
}))

function appData(overrides = {}) {
  return {
    initializing: false, authReady: true, mfaPending: false, session: { user: { id: 'me' } }, profile: { id: 'me' }, setProfile: () => {},
    requests: [], donors: [], notifications: [], dataStatus: {}, realtimeStatus: 'live', realtimeAlert: null,
    dismissAlert: () => {}, refreshData: async () => {}, refreshRequests: async () => {}, markRead: async () => {},
    signOut: async () => {}, syncSession: async () => {},
    ...overrides,
  }
}

// jsdom has no scrolling; ScrollToTop calls it on every route.
beforeEach(() => { mocks.chatbotCrashes = false; window.scrollTo = () => {} })
afterEach(cleanup)

describe('App shell', () => {
  it('builds the live alert toast from the alert kind, not the stored English title', async () => {
    mocks.data = appData({ realtimeAlert: { id: 'n1', kind: 'ACCEPTED', title: 'Ravi accepted your request', body: 'You can now see their contact details and chat.' } })
    render(<App />)
    expect((await screen.findByRole('status')).textContent).toMatch('A donor accepted your request. Open your alerts to see their contact details.')
    expect(screen.queryByText(/Ravi accepted your request/)).toBeNull()
  })

  // Regression: the site was hidden behind a blank loading page until the
  // profile arrived (about 6 s on a slow day).
  it('draws the site frame as soon as the session is known, with the loader floating over it', async () => {
    mocks.data = appData({ initializing: true, authReady: true })
    render(<App />)
    // The real header and footer are drawn, with the bars floating over them;
    // the page mounts only once loading is done, so no button works half-ready.
    expect(await screen.findByRole('banner')).toBeTruthy()
    expect(screen.getByRole('contentinfo')).toBeTruthy()
    expect(document.querySelector('.bc-preloader')).not.toBeNull()
    expect(screen.queryByRole('heading', { name: 'Routes' })).toBeNull()

    cleanup()
    mocks.data = appData({ initializing: false, authReady: true })
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Routes' })).toBeTruthy()
    expect(document.querySelector('.bc-preloader')).toBeNull()
  })

  it('shows only the loader until the session check finishes', async () => {
    mocks.data = appData({ initializing: true, authReady: false })
    render(<App />)
    expect(document.querySelector('.bc-preloader')).not.toBeNull()
    expect(screen.queryByRole('heading', { name: 'Routes' })).toBeNull()
  })

  it('does not render the assistant while the two-step code is pending', async () => {
    mocks.data = appData({ mfaPending: true })
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Two-step code' })).toBeTruthy()
    expect(screen.queryByRole('complementary', { name: 'Assistant' })).toBeNull()
  })

  // Regression: the assistant (which cleans up on sign-out) is not mounted on
  // the two-step screen, so signing out from there kept the saved chat.
  it('deletes the saved chat on sign-out even from the two-step screen', async () => {
    window.localStorage.setItem('bconnect_ai_chat_v3:me', JSON.stringify([{ role: 'user', text: 'private question' }]))
    mocks.data = appData({ mfaPending: true })
    const { rerender } = render(<App />)
    expect(await screen.findByRole('heading', { name: 'Two-step code' })).toBeTruthy()
    mocks.data = appData({ mfaPending: false, session: null, profile: null })
    rerender(<App />)
    expect(window.localStorage.getItem('bconnect_ai_chat_v3:me')).toBeNull()
  })

  it('renders the assistant once signed in, and an assistant crash leaves the page standing', async () => {
    mocks.data = appData()
    render(<App />)
    expect(await screen.findByRole('complementary', { name: 'Assistant' })).toBeTruthy()
    cleanup()

    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.chatbotCrashes = true
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Routes' })).toBeTruthy()
    expect(screen.queryByText(/Something went wrong/)).toBeNull()
    quiet.mockRestore()
  })
})

describe('alertToastText', () => {
  const en = makeTranslator(null)
  const ta = makeTranslator(tamilDictionary)

  it('has a sentence for every alert kind and passes message text through', () => {
    expect(alertToastText(en, { kind: 'REQUEST', title: 'Ravi needs O+ blood' })).toBe('Someone asked you for blood. Open your alerts to answer.')
    expect(alertToastText(en, { kind: 'DECLINED', title: 'Ravi cannot help right now' })).toBe('A donor cannot help right now. Try another donor.')
    expect(alertToastText(en, { kind: 'MESSAGE', title: 'Ravi M', body: 'I can come at 5' })).toBe('New message from Ravi M: I can come at 5')
    expect(alertToastText(en, { kind: 'GENERAL', title: 'A blood request was closed' })).toBe('A blood request was closed')
    expect(alertToastText(en, { kind: 'GENERAL' })).toBe('You have a new alert.')
  })

  it('is translated into Tamil', () => {
    expect(alertToastText(ta, { kind: 'REQUEST' })).toBe(tamilDictionary['Someone asked you for blood. Open your alerts to answer.'])
    expect(alertToastText(ta, { kind: 'GENERAL', title: 'A blood request was closed' })).toBe(tamilDictionary['A blood request was closed'])
  })
})
