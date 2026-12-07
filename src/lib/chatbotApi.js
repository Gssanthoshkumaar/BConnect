/**
 * B Connect Assist — client API.
 * Calls the server-side /api/chatbot endpoint (no API keys in frontend code)
 * and sends emergency requests through the person-to-person request RPC.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient.js'
import { compatibleDonorGroups, isValidBloodGroup } from './utils.js'
import { ASSISTANT_DONORS_PER_SEND, OPEN_STATUSES, sendDonationRequest } from './p2pApi.js'
import { CHAT_PAGES, cleanAction, cleanSafety, cleanSuggestionIds } from '../data/chatbotSuggestions.js'
import { ELIGIBILITY_DISCLAIMER, ELIGIBILITY_REASONS } from '../data/chatbotContent.js'
import { fillIn } from './i18n.js'

export const MESSAGE_MAX = 800
const HISTORY_TURNS = 4
const HISTORY_MAX_CHARS = 2000
const ASK_TIMEOUT_MS = 12000
// Matches MAX_TEXT in server/emergencyNotify.js, which rejects longer text.
export const HOSPITAL_MAX = 120
export const CITY_MAX = 80
// Fills the {cityMax} / {hospitalMax} placeholders of the validation messages.
export const EMERGENCY_LIMITS = { cityMax: CITY_MAX, hospitalMax: HOSPITAL_MAX }

// Stored and sent in English (the donor's note and the deadline depend on the
// exact value); the screen shows t(option).
export const URGENCY_OPTIONS = [
  'Immediate (within 2 hours)',
  'Urgent (within 6 hours)',
  'Today (within 24 hours)',
]

// English keys, translated where the chat renders them (assistant.js INDIRECT).
export const ASK_ERRORS = {
  401: 'Please sign in to ask your own questions. The ready-made options work without signing in.',
  429: 'You’ve asked a lot of questions in a short time. Please try again in a few minutes.',
  unavailable: 'I can’t answer that right now. Please try again in a little while.',
}

// `answer` is an English key here, never translated text.
const askError = (key) => ({ ok: false, answer: ASK_ERRORS[key], suggestions: key === 401 ? ['sign_in'] : [] })

/**
 * The conversation sent with a question: only typed questions and AI answers
 * (never eligibility results, request details or blood-bank lists), the last
 * few turns, oldest dropped first until it fits the server's size limit.
 */
export function buildHistory(messages = []) {
  const turns = messages
    .filter((m) => m && m.freeText && (m.role === 'user' || m.role === 'bot'))
    .slice(-HISTORY_TURNS)
    .map((m) => ({ role: m.role, text: String(m.text || '').slice(0, MESSAGE_MAX) }))
  let total = turns.reduce((sum, turn) => sum + turn.text.length, 0)
  while (turns.length && total > HISTORY_MAX_CHARS) total -= turns.shift().text.length
  return turns
}

function timeoutSignal() {
  return typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(ASK_TIMEOUT_MS)
    : undefined
}

/**
 * Asks the server one free-text question. Never throws: every failure
 * becomes a short message the chat can show. Besides the question and a few
 * earlier typed turns, only the language and an allowlisted page name are
 * sent: never a name, phone number, city or any other profile detail.
 * Returns { ok, answer, suggestions (ids), offline?, safety?, action? }. When ok is false the
 * answer is an English key from ASK_ERRORS, to be shown with t().
 */
export async function askChatbot(message, { history = [], language = 'en', page = 'other', accessToken = '', fetchImpl = fetch } = {}) {
  // The language only asks the server to answer in it.
  const lang = language === 'ta' ? 'ta' : 'en'
  const where = CHAT_PAGES.includes(page) ? page : 'other'
  const trimmed = String(message || '').trim()
  if (!trimmed || trimmed.length > MESSAGE_MAX) return askError('unavailable')
  // The endpoint needs a signed-in session; do not spend a request without one.
  if (!accessToken) return askError(401)

  try {
    const res = await fetchImpl('/api/chatbot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ message: trimmed, language: lang, history, page: where }),
      signal: timeoutSignal(),
    })
    if (res.status === 401) return askError(401)
    if (res.status === 429) return askError(429)
    if (!res.ok) return askError('unavailable')
    const data = await res.json().catch(() => null)
    const answer = typeof data?.answer === 'string' ? data.answer.trim() : ''
    if (!answer) return askError('unavailable')
    const safety = cleanSafety(data.safety)
    const action = cleanAction(data.action)
    return {
      ok: true,
      answer,
      suggestions: cleanSuggestionIds(data.suggestions),
      offline: data.offline === true,
      ...(safety ? { safety } : {}),
      ...(action ? { action } : {}),
    }
  } catch {
    return askError('unavailable')
  }
}

/**
 * Educational blood donation eligibility helper.
 * Never guarantees eligibility or replaces medical officer screening.
 * `sex` is 'male', 'female' or '' (unknown: the longer 4-month gap applies).
 * The gap matches src/components/BloodGuide.jsx: 3 months (men), 4 months (women).
 */
export function evaluateDonationEligibility({ age, weightKg, daysSinceLastDonation, hasHealthRisk, sex = '' }) {
  const numAge = Number(age)
  const numWeight = Number(weightKg)
  const numDays = daysSinceLastDonation === 'never' ? Infinity : Number(daysSinceLastDonation)
  const minGapDays = sex === 'male' ? 90 : 120

  const codes = []
  if (!Number.isFinite(numAge) || numAge < 18 || numAge > 65) codes.push('age')
  if (!Number.isFinite(numWeight) || numWeight < 45) codes.push('weight')
  if (Number.isNaN(numDays) || numDays < minGapDays) codes.push('gap')
  if (hasHealthRisk) codes.push('health')

  return {
    mayBeEligible: codes.length === 0,
    codes,
    reasons: codes.map((code) => ELIGIBILITY_REASONS[code]),
    disclaimer: ELIGIBILITY_DISCLAIMER,
  }
}

/**
 * Checks the emergency request fields collected by the chatbot.
 * Returns null, or { field, message } where message is an English key with
 * {cityMax} / {hospitalMax} placeholders (fill with EMERGENCY_LIMITS).
 * No phone number or case note is collected: contact details are shared only
 * through get_donation_contacts after a donor accepts.
 */
export function checkEmergencyRequest(form) {
  if (!isValidBloodGroup(form?.bloodGroup)) return { field: 'bloodGroup', message: 'Select a valid blood group (e.g., O+, A-, AB+).' }
  const city = String(form.city || '').trim()
  if (city.length < 2 || city.length > CITY_MAX) {
    return { field: 'city', message: 'Enter a valid city or district (2–{cityMax} characters).' }
  }
  const hospital = String(form.hospitalName || '').trim()
  if (hospital.length < 2 || hospital.length > HOSPITAL_MAX) {
    return { field: 'hospitalName', message: 'Enter a valid hospital name (2–{hospitalMax} characters).' }
  }
  const units = Number(form.units)
  if (!Number.isInteger(units) || units < 1 || units > 10) {
    return { field: 'units', message: 'Enter number of units between 1 and 10.' }
  }
  if (!URGENCY_OPTIONS.includes(form.urgency)) return { field: 'urgency', message: 'Select the required urgency.' }
  return null
}

/** The first problem with an emergency request in plain English, or ''. */
export function validateEmergencyRequest(form) {
  const problem = checkEmergencyRequest(form)
  return problem ? fillIn(problem.message, EMERGENCY_LIMITS) : ''
}

function urgencyToIso(urgency, now = Date.now()) {
  const hours = urgency === URGENCY_OPTIONS[0] ? 2 : urgency === URGENCY_OPTIONS[1] ? 6 : 24
  return new Date(now + hours * 3600_000).toISOString()
}

/** The note every chosen donor sees before accepting: urgency only, no contact details. */
export function buildRequestNote(urgency) {
  return `Emergency request (${urgency}) sent through B Connect Assist.`
}

/**
 * Opted-in available compatible donors, same city first, then exact group,
 * then verified. Donors this member already has an open request with are left
 * out: the database refuses a second one, which showed as an error.
 */
export function rankDonors(form, donors = [], userId = null, requests = []) {
  const allowedGroups = compatibleDonorGroups(form.bloodGroup)
  const targetCity = String(form.city || '').trim().toLowerCase()
  const isLocal = (d) => (d.city || '').trim().toLowerCase() === targetCity
  const asked = new Set(requests
    .filter((r) => r.requester_id === userId && OPEN_STATUSES.includes(r.status))
    .map((r) => r.donor_id))
  const pool = donors.filter(
    (d) => d.id && d.id !== userId && !asked.has(d.id) && d.availability === 'Available' && allowedGroups.includes(d.blood_group),
  )
  const ranked = [...pool].sort((a, b) => {
    if (isLocal(a) !== isLocal(b)) return Number(isLocal(b)) - Number(isLocal(a))
    const aExact = Number(a.blood_group === form.bloodGroup)
    const bExact = Number(b.blood_group === form.bloodGroup)
    if (aExact !== bExact) return bExact - aExact
    return Number(Boolean(b.verified)) - Number(Boolean(a.verified))
  })
  return { ranked, expandedRadius: pool.length > 0 && !pool.some(isLocal) }
}

/**
 * Sends person-to-person requests to the best few compatible donors, one at a time
 * so the best-ranked donors get it if a database limit stops the rest.
 * Returns { mode: 'preview' | 'no_donors' | 'submitted' | 'failed',
 *           submittedRequests, failures, expandedRadius }.
 */
export async function submitEmergencyBloodRequest(
  form,
  { user, donors = [], requests = [], accessToken = '', client = supabase, fetchImpl = fetch, configured = isSupabaseConfigured } = {},
) {
  const errorMsg = validateEmergencyRequest(form)
  if (errorMsg) throw new Error(errorMsg)

  const empty = { submittedRequests: [], failures: [], expandedRadius: false }
  if (!configured || !user?.id) return { mode: 'preview', ...empty }

  const { ranked, expandedRadius } = rankDonors(form, donors, user.id, requests)
  const chosen = ranked.slice(0, ASSISTANT_DONORS_PER_SEND)
  if (!chosen.length) return { mode: 'no_donors', ...empty }

  const city = form.city.trim()
  const hospitalName = form.hospitalName.trim()
  const units = Number(form.units)
  const neededBy = urgencyToIso(form.urgency)
  const message = buildRequestNote(form.urgency)

  const submittedRequests = []
  const failures = []
  for (const donor of chosen) {
    try {
      const row = await sendDonationRequest(
        { donorId: donor.id, bloodGroup: form.bloodGroup, units, hospitalName, city, neededBy, message },
        client,
      )
      if (!row?.id) throw new Error('No request was created.')
      submittedRequests.push({
        id: row.id,
        status: row.status || 'PENDING',
        donorLabel: donor.name || 'Registered donor',
        donorCity: donor.city || city,
        donorGroup: donor.blood_group,
      })
    } catch (error) {
      failures.push({ donorLabel: donor.name || 'Registered donor', error })
    }
  }

  // Optional coordinator SMS. The server checks for a matching request this
  // user just sent, so it is only worth calling when one went through.
  if (submittedRequests.length && accessToken) {
    fetchImpl('/api/emergency-notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ bloodGroup: form.bloodGroup, city, hospitalName: hospitalName.slice(0, HOSPITAL_MAX), units }),
    }).catch(() => {})
  }

  return {
    mode: submittedRequests.length ? 'submitted' : 'failed',
    submittedRequests,
    failures,
    expandedRadius,
  }
}
