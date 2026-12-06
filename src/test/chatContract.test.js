// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { askChatbot, buildHistory } from '../lib/chatbotApi.js'
import { buildContents, validateChatPayload } from '../../server/chatbotService.js'
import { CHAT_PAGES, SUGGESTION_IDS } from '../data/chatbotSuggestions.js'

// The browser and server halves of the assistant were written separately,
// each against a mock of the other. This feeds the request the browser really
// builds into the server's own checks, so the two cannot drift apart.
describe('assistant browser ↔ server contract', () => {
  it('the request the browser sends is accepted by the server as-is', async () => {
    const messages = [
      { role: 'bot', text: 'Welcome!', freeText: false },
      { role: 'user', text: 'Can I donate after a cold?', freeText: true },
      { role: 'bot', text: 'Usually after you feel well for a few days.', freeText: true },
      { role: 'bot', text: 'Eligibility result: eligible', freeText: false },
      { role: 'user', text: 'x'.repeat(790), freeText: true },
      { role: 'bot', text: 'y'.repeat(790), freeText: true },
      { role: 'user', text: 'And after a vaccine?', freeText: true },
      { role: 'bot', text: 'It depends on the vaccine.', freeText: true },
    ]
    let sent
    const fetchImpl = vi.fn(async (url, init) => {
      sent = { url, init, body: JSON.parse(init.body) }
      return Response.json({ answer: 'Ok', suggestions: ['blood_banks', 'made_up_id'] })
    })

    const reply = await askChatbot('What about a tattoo?', { history: buildHistory(messages), language: 'ta', page: 'dashboard', accessToken: 'token', fetchImpl })

    expect(sent.url).toBe('/api/chatbot')
    expect(sent.init.headers.Authorization).toBe('Bearer token')
    const input = validateChatPayload(sent.body)
    expect(input.valid).toBe(true)
    expect(input.language).toBe('ta')
    expect(input.message).toBe('What about a tattoo?')
    expect(input.page).toBe('dashboard')
    expect(Object.keys(sent.body).sort()).toEqual(['history', 'language', 'message', 'page'])
    // Canned cards (freeText: false) never leave the browser.
    expect(JSON.stringify(sent.body.history)).not.toMatch(/Eligibility result|Welcome!/)
    expect(sent.body.history.length).toBeLessThanOrEqual(4)
    expect(sent.body.history.reduce((n, t) => n + t.text.length, 0)).toBeLessThanOrEqual(2000)

    // What Gemini would receive starts with the user and alternates.
    const contents = buildContents(input.history, input.message)
    expect(contents[0].role).toBe('user')
    contents.forEach((turn, i) => { if (i) expect(turn.role).not.toBe(contents[i - 1].role) })
    expect(contents.at(-1).parts[0].text).toBe('What about a tattoo?')

    // Only known suggestion ids reach the chat.
    expect(reply.ok).toBe(true)
    expect(reply.suggestions.every((id) => SUGGESTION_IDS.includes(id))).toBe(true)
    expect(reply.suggestions).not.toContain('made_up_id')
  })

  it('sends a page name the server accepts, whatever the browser passes', async () => {
    let body
    const fetchImpl = vi.fn(async (url, init) => {
      body = JSON.parse(init.body)
      return Response.json({ answer: 'Ok', suggestions: ['open_settings', 'open_profile', 'find_donors'] })
    })
    for (const page of CHAT_PAGES) {
      await askChatbot('Hi?', { page, accessToken: 'token', fetchImpl })
      expect(validateChatPayload(body).page).toBe(page)
    }
    const reply = await askChatbot('Hi?', { page: '/settings?id=7', accessToken: 'token', fetchImpl })
    expect(body.page).toBe('other')
    // At most 2 follow-ups, all of them ids the browser knows.
    expect(reply.suggestions).toEqual(['open_settings', 'open_profile'])
  })
})
