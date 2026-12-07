/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
// Person-to-person blood requests: a member asks a listed donor directly, the
// donor accepts or declines, and after acceptance the two can see each other's
// contact details and chat. Every change goes through a database function that
// checks the rules (limits, blocks, two-step); the browser never writes rows.
import { supabase } from './supabaseClient.js'
import { newIdempotencyKey } from './pilotApi.js'

// The database allows 30 requests waiting for an answer at once and 50 a day
// (migration 16), so a member can ask as many donors as a patient needs.
export const MAX_WAITING_REQUESTS = 30
// B Connect Assist chooses donors itself, so it asks only the best few; the
// Request blood page lets the member choose any number.
export const ASSISTANT_DONORS_PER_SEND = 5
export const MESSAGE_LIMIT = 1000
export const NOTE_LIMIT = 500
export const OPEN_STATUSES = ['PENDING', 'ACCEPTED']

const one = (data) => (Array.isArray(data) ? data[0] : data)

/** Sends one request to one listed donor. Retrying with the same key is safe. */
export async function sendDonationRequest({ donorId, bloodGroup, units, hospitalName, city, neededBy, message, idempotencyKey = newIdempotencyKey() }, client = supabase) {
  const { data, error } = await client.rpc('send_donation_request', {
    p_donor_id: donorId,
    p_blood_group: bloodGroup,
    p_units: units,
    p_hospital_name: hospitalName,
    p_city: city,
    p_needed_by: neededBy,
    p_message: message || null,
    p_idempotency_key: idempotencyKey,
  })
  if (error) throw error
  return one(data)
}

export async function respondToRequest(requestId, accept, client = supabase) {
  const { data, error } = await client.rpc('respond_to_donation_request', { p_request_id: requestId, p_accept: accept })
  if (error) throw error
  return one(data)
}

export async function cancelRequest(requestId, client = supabase) {
  const { data, error } = await client.rpc('cancel_donation_request', { p_request_id: requestId })
  if (error) throw error
  return one(data)
}

/** The other person's phone, email, city and (if they allow it) address. Accepted requests only. */
export async function getContacts(requestId, client = supabase) {
  const { data, error } = await client.rpc('get_donation_contacts', { p_request_id: requestId })
  if (error) throw error
  return one(data) || null
}

export async function listMessages(requestIds, client = supabase) {
  if (!requestIds.length) return []
  const { data, error } = await client
    .from('donation_messages')
    .select('id, request_id, sender_id, body, created_at')
    .in('request_id', requestIds)
    .order('created_at', { ascending: true })
    .limit(500)
  if (error) throw error
  return data || []
}

export async function sendMessage(requestId, body, client = supabase) {
  const { data, error } = await client.rpc('send_donation_message', { p_request_id: requestId, p_body: body })
  if (error) throw error
  return one(data)
}

export async function setBlocked(userId, blocked, client = supabase) {
  const { error } = await client.rpc('set_user_block', { p_user_id: userId, p_block: blocked })
  if (error) throw error
}

export async function listBlocked(client = supabase) {
  const { data, error } = await client.from('user_blocks').select('blocked_id, created_at').order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export async function reportUser(userId, requestId, reason, client = supabase) {
  const { error } = await client.rpc('report_user', { p_user_id: userId, p_request_id: requestId || null, p_reason: reason })
  if (error) throw error
}

/** Marks every unread alert about one person as read (opening their conversation). */
export async function markPersonRead(userId, personId, client = supabase) {
  const { error } = await client.from('notifications').update({ status: 'read' })
    .eq('user_id', userId).eq('actor_id', personId).eq('status', 'unread')
  if (error) throw error
}

/** The other person in a request, from the signed-in user's point of view. */
export function counterpart(request, userId) {
  const iAmRequester = request.requester_id === userId
  return {
    id: iAmRequester ? request.donor_id : request.requester_id,
    name: (iAmRequester ? request.donor_name : request.requester_name) || (iAmRequester ? 'Donor' : 'B Connect member'),
    role: iAmRequester ? 'donor' : 'requester',
  }
}

export const CHIP_KINDS = {
  all: null,
  requests: ['REQUEST'],
  accepted: ['ACCEPTED'],
  declined: ['DECLINED'],
  messages: ['MESSAGE'],
  general: ['GENERAL'],
}

/**
 * Groups alerts and requests into one row per person, newest first, like a
 * messaging app: last alert, unread count and the requests between the two.
 * Alerts without a person (system notices) are grouped under "general".
 */
export function groupByPerson(notifications, requests, userId) {
  const people = new Map()
  const touch = (id, name) => {
    const key = id || 'general'
    if (!people.has(key)) people.set(key, { id: key, name: id ? name : 'B Connect', isSystem: !id, notes: [], requests: [], unread: 0, lastAt: '' })
    const person = people.get(key)
    if (name && id && (!person.name || person.name === 'Donor' || person.name === 'B Connect member')) person.name = name
    return person
  }
  for (const request of requests) {
    const other = counterpart(request, userId)
    const person = touch(other.id, other.name)
    person.requests.push(request)
    if (request.created_at > person.lastAt) person.lastAt = request.created_at
  }
  for (const note of notifications) {
    const request = requests.find((r) => r.id === note.donation_request_id)
    const name = request ? counterpart(request, userId).name : note.title
    const person = touch(note.actor_id, name)
    person.notes.push(note)
    if (note.status === 'unread') person.unread += 1
    if (note.created_at > person.lastAt) person.lastAt = note.created_at
  }
  for (const person of people.values()) {
    person.notes.sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    person.requests.sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    person.last = person.notes[0] || null
    person.kinds = new Set(person.notes.map((n) => n.kind || 'GENERAL'))
  }
  return [...people.values()].sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1))
}

export function matchesChip(person, chip) {
  const kinds = CHIP_KINDS[chip]
  if (!kinds) return true
  if (chip === 'general') return person.isSystem || person.kinds.has('GENERAL')
  return kinds.some((kind) => person.kinds.has(kind))
}
