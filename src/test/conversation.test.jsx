// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ConversationPage from '../pages/ConversationPage.jsx'
import { makeAuth, renderWithAuth } from './renderWithAuth.jsx'
import { supabase } from '../lib/supabaseClient.js'

vi.mock('../lib/supabaseClient.js', () => ({ isSupabaseConfigured: true, supabase: { rpc: vi.fn(), from: vi.fn() } }))

afterEach(cleanup)

const pending = { id: 'r1', requester_id: 'p1', donor_id: 'user-1', requester_name: 'Priya S', donor_name: 'Asha K', blood_group: 'O+', units: 1, hospital_name: 'City Hospital', city: 'Chennai', needed_by: '2026-11-26T10:00:00Z', safe_message: 'Ward 4', status: 'PENDING', created_at: '2026-11-24T10:00:00Z' }
const accepted = { id: 'r2', requester_id: 'user-1', donor_id: 'p2', requester_name: 'Asha K', donor_name: 'Ravi M', blood_group: 'A+', units: 2, hospital_name: 'Govt Hospital', city: 'Chennai', needed_by: '2026-11-26T10:00:00Z', status: 'ACCEPTED', created_at: '2026-11-23T10:00:00Z' }
const contact = { user_id: 'p2', full_name: 'Ravi M', phone_number: '+91 98765 43210', email: 'ravi@example.com', city: 'Chennai', address: null }
const earlier = [{ id: 'm1', request_id: 'r2', sender_id: 'p2', body: 'I can come at 5', created_at: '2026-11-24T09:00:00Z' }]

// A chainable stand-in for supabase.from(...).select(...).in(...)… that resolves like the client.
function query(result) {
  const chain = {}
  for (const method of ['select', 'in', 'order', 'limit', 'update', 'eq']) chain[method] = vi.fn(() => chain)
  chain.then = (resolve, reject) => Promise.resolve(result).then(resolve, reject)
  return chain
}

beforeEach(() => {
  supabase.rpc.mockReset()
  supabase.from.mockReset()
  supabase.from.mockImplementation((table) => {
    if (table === 'donation_messages') return query({ data: earlier, error: null })
    if (table === 'user_blocks') return query({ data: [], error: null })
    return query({ data: null, error: null })
  })
  supabase.rpc.mockImplementation(async (name, args) => {
    if (name === 'get_donation_contacts') return { data: [contact], error: null }
    if (name === 'send_donation_message') {
      return { data: { id: 'm2', request_id: args.p_request_id, sender_id: 'user-1', body: args.p_body, created_at: new Date().toISOString() }, error: null }
    }
    return { data: { id: args?.p_request_id || null }, error: null }
  })
})

const open = (personId, overrides) => renderWithAuth(<ConversationPage />, {
  auth: makeAuth(overrides),
  route: `/messages/${personId}`,
  path: '/messages/:personId',
})

describe('Conversation', () => {
  it('lets the donor accept a request, then refreshes the list', async () => {
    const refreshRequests = vi.fn().mockResolvedValue()
    const user = userEvent.setup()
    open('p1', { requests: [pending], refreshRequests })
    expect(screen.getByRole('heading', { level: 1, name: 'Priya S' })).toBeTruthy()
    expect(screen.getByText('Chat opens after the donor accepts.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Accept' }))
    expect(supabase.rpc).toHaveBeenCalledWith('respond_to_donation_request', { p_request_id: 'r1', p_accept: true })
    await waitFor(() => expect(refreshRequests).toHaveBeenCalled())
    expect((await screen.findByRole('status')).textContent).toMatch(/You accepted/)
  })

  it('lets the donor decline a request', async () => {
    const user = userEvent.setup()
    open('p1', { requests: [pending] })
    await user.click(screen.getByRole('button', { name: 'Decline' }))
    expect(supabase.rpc).toHaveBeenCalledWith('respond_to_donation_request', { p_request_id: 'r1', p_accept: false })
  })

  it('shows the requester a waiting state with Cancel request', async () => {
    const user = userEvent.setup()
    const mine = { ...pending, requester_id: 'user-1', donor_id: 'p1', donor_name: 'Priya S' }
    open('p1', { requests: [mine] })
    expect(screen.getByText('Waiting for their answer')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Cancel request' }))
    expect(supabase.rpc).toHaveBeenCalledWith('cancel_donation_request', { p_request_id: 'r1' })
  })

  it('shows contact details with call and email links once accepted', async () => {
    open('p2', { requests: [accepted] })
    const call = await screen.findByRole('link', { name: /Call/ })
    expect(call.getAttribute('href')).toBe('tel:+919876543210')
    expect(screen.getByRole('link', { name: 'ravi@example.com' }).getAttribute('href')).toBe('mailto:ravi@example.com')
    expect(screen.getByText('Address not shared')).toBeTruthy()
    expect(screen.getByText(/Never pay or accept money for blood/)).toBeTruthy()
    expect(supabase.rpc).toHaveBeenCalledWith('get_donation_contacts', { p_request_id: 'r2' })
  })

  it('says contact details are no longer shared when the database returns none (no error, no Retry)', async () => {
    supabase.rpc.mockImplementation(async (name) => (name === 'get_donation_contacts' ? { data: [], error: null } : { data: null, error: null }))
    open('p2', { requests: [accepted] })
    expect(await screen.findByText('Contact details are no longer shared for this request.')).toBeTruthy()
    expect(screen.queryByText('Contact details could not be loaded.')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
    expect(screen.queryByRole('link', { name: /Call/ })).toBeNull()
  })

  it('still offers Retry when loading contact details fails', async () => {
    supabase.rpc.mockImplementation(async (name) => (name === 'get_donation_contacts' ? { data: null, error: { message: 'Failed to fetch' } } : { data: null, error: null }))
    open('p2', { requests: [accepted] })
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeTruthy()
  })

  it('loads the chat and sends a message with Enter', async () => {
    const user = userEvent.setup()
    open('p2', { requests: [accepted] })
    const log = screen.getByRole('log')
    expect(await within(log).findByText('I can come at 5')).toBeTruthy()
    await user.type(screen.getByLabelText('Message'), 'See you at the blood bank{Enter}')
    expect(supabase.rpc).toHaveBeenCalledWith('send_donation_message', { p_request_id: 'r2', p_body: 'See you at the blood bank' })
    expect(await within(log).findByText('See you at the blood bank')).toBeTruthy()
    expect(screen.getByLabelText('Message').value).toBe('')
  })

  it('marks this person’s alerts as read when opened', async () => {
    const markRead = vi.fn().mockResolvedValue()
    const notifications = [
      { id: 'n1', kind: 'MESSAGE', actor_id: 'p2', donation_request_id: 'r2', title: 'Ravi M', body: 'Hi', status: 'unread', created_at: '2026-11-24T09:00:00Z' },
      { id: 'n2', kind: 'REQUEST', actor_id: 'p9', donation_request_id: 'r9', title: 'Other', body: 'x', status: 'unread', created_at: '2026-11-24T09:00:00Z' },
    ]
    open('p2', { requests: [accepted], notifications, markRead })
    await waitFor(() => expect(markRead).toHaveBeenCalledWith(['n1']))
    expect(supabase.from).toHaveBeenCalledWith('notifications')
  })

  it('asks before blocking, then blocks', async () => {
    const user = userEvent.setup()
    open('p2', { requests: [accepted] })
    await user.click(screen.getByRole('button', { name: 'More options' }))
    await user.click(screen.getByRole('menuitem', { name: 'Block' }))
    const dialog = screen.getByRole('dialog', { name: 'Block Ravi M?' })
    expect(dialog.textContent).toMatch(/They will not be able to send you requests or messages/)
    expect(supabase.rpc).not.toHaveBeenCalledWith('set_user_block', expect.anything())
    await user.click(within(dialog).getByRole('button', { name: 'Block' }))
    expect(supabase.rpc).toHaveBeenCalledWith('set_user_block', { p_user_id: 'p2', p_block: true })
    expect((await screen.findByRole('status')).textContent).toMatch(/Blocked/)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('requires a reason before sending a report', async () => {
    const user = userEvent.setup()
    open('p2', { requests: [accepted] })
    await user.click(screen.getByRole('button', { name: 'More options' }))
    await user.click(screen.getByRole('menuitem', { name: 'Report' }))
    const dialog = screen.getByRole('dialog', { name: 'Report Ravi M' })
    await user.click(within(dialog).getByRole('button', { name: 'Send report' }))
    expect(within(dialog).getByRole('alert').textContent).toMatch(/few words/)
    expect(within(dialog).getByLabelText('What happened?').getAttribute('aria-invalid')).toBe('true')
    await user.type(within(dialog).getByLabelText('What happened?'), 'Asked me for money')
    await user.click(within(dialog).getByRole('button', { name: 'Send report' }))
    expect(supabase.rpc).toHaveBeenCalledWith('report_user', { p_user_id: 'p2', p_request_id: 'r2', p_reason: 'Asked me for money' })
  })

  it('shows general alerts as a list instead of a chat', () => {
    const notifications = [{ id: 'g1', kind: 'GENERAL', actor_id: null, title: 'Welcome to B Connect', body: 'Thanks for joining.', status: 'read', created_at: '2026-11-01T08:00:00Z' }]
    open('general', { notifications })
    expect(screen.getByRole('heading', { level: 1, name: 'B Connect' })).toBeTruthy()
    expect(screen.getByText('Welcome to B Connect')).toBeTruthy()
    expect(screen.queryByRole('log')).toBeNull()
    expect(screen.queryByRole('button', { name: 'More options' })).toBeNull()
  })
})
