import { describe, expect, it, vi } from 'vitest'
import { counterpart, groupByPerson, matchesChip, respondToRequest, sendDonationRequest } from './p2pApi.js'

vi.mock('./supabaseClient.js', () => ({ supabase: {} }))

const me = 'me'
const requests = [
  { id: 'r1', requester_id: me, donor_id: 'd1', requester_name: 'Asha', donor_name: 'Donor 1a2b', status: 'ACCEPTED', created_at: '2026-11-25T09:00:00Z' },
  { id: 'r2', requester_id: 'u2', donor_id: me, requester_name: 'Ravi', donor_name: 'Donor me', status: 'PENDING', created_at: '2026-11-25T08:00:00Z' },
]
const notes = [
  { id: 'n1', kind: 'ACCEPTED', actor_id: 'd1', donation_request_id: 'r1', status: 'read', title: 'x', created_at: '2026-11-25T09:05:00Z' },
  { id: 'n2', kind: 'MESSAGE', actor_id: 'd1', donation_request_id: 'r1', status: 'unread', title: 'x', created_at: '2026-11-25T09:10:00Z' },
  { id: 'n3', kind: 'REQUEST', actor_id: 'u2', donation_request_id: 'r2', status: 'unread', title: 'x', created_at: '2026-11-25T08:00:01Z' },
  { id: 'n4', kind: 'GENERAL', actor_id: null, status: 'unread', title: 'Welcome', created_at: '2026-11-24T08:00:00Z' },
]

describe('person-to-person helpers', () => {
  it('names the other person from my point of view', () => {
    expect(counterpart(requests[0], me)).toEqual({ id: 'd1', name: 'Donor 1a2b', role: 'donor' })
    expect(counterpart(requests[1], me)).toEqual({ id: 'u2', name: 'Ravi', role: 'requester' })
  })

  it('groups alerts into one row per person, newest first, with unread counts', () => {
    const people = groupByPerson(notes, requests, me)
    expect(people.map((p) => p.id)).toEqual(['d1', 'u2', 'general'])
    expect(people[0].unread).toBe(1)
    expect(people[0].last.id).toBe('n2')
    expect(people[1].requests[0].id).toBe('r2')
    expect(people[2].isSystem).toBe(true)
  })

  it('filters people by chip', () => {
    const people = groupByPerson(notes, requests, me)
    const pick = (chip) => people.filter((p) => matchesChip(p, chip)).map((p) => p.id)
    expect(pick('all')).toEqual(['d1', 'u2', 'general'])
    expect(pick('requests')).toEqual(['u2'])
    expect(pick('accepted')).toEqual(['d1'])
    expect(pick('messages')).toEqual(['d1'])
    expect(pick('general')).toEqual(['general'])
  })

  it('calls the database functions with the right arguments', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ id: 'r9' }], error: null })
    const made = await sendDonationRequest({ donorId: 'd1', bloodGroup: 'O+', units: 2, hospitalName: 'GH', city: 'Chennai', neededBy: '2030-01-01T00:00:00Z', message: '', idempotencyKey: 'k' }, { rpc })
    expect(made.id).toBe('r9')
    expect(rpc).toHaveBeenCalledWith('send_donation_request', expect.objectContaining({ p_donor_id: 'd1', p_message: null, p_idempotency_key: 'k' }))
    await respondToRequest('r9', false, { rpc })
    expect(rpc).toHaveBeenLastCalledWith('respond_to_donation_request', { p_request_id: 'r9', p_accept: false })
  })

  it('passes database errors on', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'Too many requests today.' } })
    await expect(respondToRequest('r1', true, { rpc })).rejects.toThrow(/Too many/)
  })
})
