import process from 'node:process'
import { checkRateLimit } from './chatbotService.js'
import { bearerToken, getSupabaseUser, supabaseConfig, callUserRpc } from './supabaseAuth.js'
import { sendTwilioAlert } from './twilio.js'

/**
 * POST /api/emergency-notify: an optional SMS to the on-call coordinator after
 * a member has sent blood requests from the assistant.
 *
 * Every SMS costs money and reaches a real phone, so the endpoint fails closed:
 *   1. the bearer token must be a valid Supabase session (checked with
 *      Supabase, using the public anon key and the caller's own token);
 *   2. the body must be a real blood group, sensible text and 1-10 units;
 *   3. the caller must have created a matching PENDING donation request in the
 *      last 15 minutes (read through RLS with the caller's token, so only their
 *      own requests are visible), and the SMS text comes from that stored row,
 *      not from the browser;
 *   4. at most 3 alerts an hour per account (keyed on the user id, which the
 *      caller cannot change, unlike X-Forwarded-For).
 */

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
const RECENT_MS = 15 * 60 * 1000
const MAX_TEXT = 120

const reply = (status, body, headers = {}) => ({ status, body, headers })

export function validateEmergencyPayload(body) {
  const { bloodGroup, city, hospitalName, units } = body || {}
  if (!BLOOD_GROUPS.includes(bloodGroup)) return 'Choose a valid blood group.'
  for (const [label, value] of [['city', city], ['hospital name', hospitalName]]) {
    if (typeof value !== 'string' || !value.trim()) return `Enter the ${label}.`
    if (value.trim().length > MAX_TEXT) return `Keep the ${label} under ${MAX_TEXT} characters.`
  }
  const count = Number(units)
  if (!Number.isInteger(count) || count < 1 || count > 10) return 'Units must be a whole number from 1 to 10.'
  return ''
}

export async function handleEmergencyNotify({ authorization, body }, env = process.env, fetchImpl = fetch, now = Date.now()) {
  const token = bearerToken(authorization)
  if (!token) return reply(401, { error: 'Authentication required.' })

  const supabase = supabaseConfig(env)
  if (!supabase) return reply(503, { error: 'Emergency alerts are not available right now.' })
  const headers = { apikey: supabase.anonKey, Authorization: `Bearer ${token}` }

  // 1. A real, current session.
  let user
  try {
    user = await getSupabaseUser(authorization, env, fetchImpl)
  } catch {
    return reply(503, { error: 'Emergency alerts are not available right now.' })
  }
  if (!user) return reply(401, { error: 'Authentication required.' })

  // 2. Sensible input.
  const problem = validateEmergencyPayload(body)
  if (problem) return reply(400, { error: problem })

  // 4. Per-account limit (checked before any further work).
  const limit = checkRateLimit(`sms:${user.id}`, now, { windowMs: 60 * 60 * 1000, max: 3 })
  if (!limit.allowed) {
    return reply(429, { error: `Too many alerts. Try again in ${Math.ceil(limit.retryAfterSec / 60)} minutes.` }, { 'Retry-After': String(limit.retryAfterSec) })
  }

  // 3. A matching request this person really sent, moments ago.
  const since = new Date(now - RECENT_MS).toISOString()
  const query = new URLSearchParams({
    select: 'id,blood_group,units,hospital_name,city',
    requester_id: `eq.${user.id}`,
    status: 'eq.PENDING',
    blood_group: `eq.${body.bloodGroup}`,
    created_at: `gte.${since}`,
    order: 'created_at.desc',
    limit: '1',
  })
  let request
  try {
    const res = await fetchImpl(`${supabase.url}/rest/v1/donation_requests?${query}`, { headers, signal: AbortSignal.timeout(5000) })
    request = res.ok ? (await res.json())?.[0] : null
  } catch {
    return reply(503, { error: 'Emergency alerts are not available right now.' })
  }
  if (!request) return reply(403, { error: 'Send a blood request first.' })

  // Check SMS is set up BEFORE claiming: a claim uses up the member's one
  // alert for the hour, so it must never be spent when nothing can be sent.
  const coordinatorPhone = env.TWILIO_COORDINATOR_PHONE || ''
  if (!coordinatorPhone) return reply(200, { ok: true, sms: { sent: false, reason: 'no_coordinator_phone' } })
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_PHONE_NUMBER) {
    return reply(200, { ok: true, sms: { sent: false, reason: 'twilio_not_configured' } })
  }

  // The database allows one alert per member per hour and marks the request
  // (claim_emergency_alert, migration 14), so repeats from any server
  // instance are refused.
  let claimed
  try {
    claimed = await callUserRpc('claim_emergency_alert', { p_request_id: request.id }, `Bearer ${token}`, env, fetchImpl)
  } catch {
    return reply(503, { error: 'Emergency alerts are not available right now.' })
  }
  if (claimed !== true) return reply(429, { error: 'An alert was already sent for your recent request.' })


  const sms = await sendTwilioAlert({
    to: coordinatorPhone,
    message: `B Connect Emergency: ${request.units || 1} unit(s) of ${request.blood_group} needed at ${String(request.hospital_name).slice(0, MAX_TEXT)}, ${String(request.city).slice(0, MAX_TEXT)}.`,
  }, env, fetchImpl)
  return reply(200, { ok: true, sms })
}
