// What a row, a pill or a typed message does in B Connect Assist, decided in
// the browser. Rows and pills carry action ids; typed text becomes a local
// action only when it is exactly one of the labels or a plain "how do I…"
// question about the website, so a real question such as "Am I eligible after
// malaria?" still reaches the server.
import { ACTION_LABELS, CONTEXT_HINTS, LOCAL_ANSWERS, NAV_TARGETS } from '../data/chatbotContent.js'
import { needsProfileCompletion } from './profileCompletion.js'

// Action id → what it does. `convo` starts a short conversation
// (src/lib/chatFlows.js), `flow` opens a card, `answer` shows a fixed reply
// from chatbotContent, `nav` opens a page, `menu` shows the actions again.
export const SUGGESTION_ACTIONS = {
  eligibility: { convo: 'eligibility' },
  blood_banks: { flow: 'bloodbanks' },
  emergency_request: { convo: 'request' },
  request_status: { flow: 'status' },
  more: { menu: true },
  ...Object.fromEntries(Object.keys(LOCAL_ANSWERS).map((id) => [id, { answer: id }])),
  ...Object.fromEntries(Object.keys(NAV_TARGETS).map((id) => [id, { nav: id }])),
}

/** The action's English label (a translation key), or ''. */
export function suggestionLabel(id) {
  return ACTION_LABELS[id] || ''
}

/** The fixed answer for an id: { text (English key), suggestions, go? }, or null. */
export function localAnswer(id) {
  return LOCAL_ANSWERS[id] || null
}

function normaliseIntentText(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[?.!।]+$/u, '')
    .trim()
}

const identity = (text) => text
const LABELLED = Object.keys(ACTION_LABELS).filter((id) => id !== 'more' && SUGGESTION_ACTIONS[id])

/**
 * The action id for text that is exactly an action label, in English or in
 * the language `t` translates to, otherwise null.
 */
export function matchExactIntent(text, t = identity) {
  const wanted = normaliseIntentText(text)
  if (!wanted) return null
  return LABELLED.find((id) => {
    const label = ACTION_LABELS[id]
    return normaliseIntentText(label) === wanted || normaliseIntentText(t(label)) === wanted
  }) || null
}

// Short "how do I…" questions about the website, answered from LOCAL_ANSWERS.
// First match wins, so the narrower patterns come first.
const GUIDE_PATTERNS = [
  ['guide_two_step', /\b(two[- ]?step|2[- ]?step|2fa|two[- ]?factor|authenticator)\b/],
  ['guide_delete', /\b(delete|erase|remove)\b.*\b(account|my data|my profile)\b/],
  ['guide_language', /\b(change|switch|set)\b.*\blanguage\b|\blanguage\b.*\b(change|switch)\b/],
  ['guide_availability', /\b(hide (me|myself|my profile)|unlist|availability|stop (getting|receiving) requests)\b/],
  ['guide_after_accept', /\b(after|once|when)\b.*\b(donor )?accept(s|ed)?\b/],
  ['guide_choose_donor', /\b(choose|pick|select)\b.*\bdonors?\b/],
  ['guide_request', /\bhow\b.*\b(send|make|create|raise|post)\b.*\brequests?\b/],
  ['guide_find', /\bhow\b.*\b(find|search|look for|get)\b.*\bdonors?\b/],
]
const GUIDE_MAX_CHARS = 140

/** A website how-to id for a short typed question, otherwise null. */
export function matchGuideIntent(text) {
  const wanted = normaliseIntentText(text)
  if (!wanted || wanted.length > GUIDE_MAX_CHARS) return null
  return GUIDE_PATTERNS.find(([, pattern]) => pattern.test(wanted))?.[0] || null
}

// A navigation is pointless on the page it opens.
const PAGE_OF_ACTION = {
  find_donors: 'find_blood',
  open_alerts: 'notifications',
  open_profile: 'profile',
  open_settings: 'settings',
  open_dashboard: 'dashboard',
  complete_profile: 'complete_profile',
}
const PAGE_TIP = {
  find_blood: 'guide_choose_donor',
  request_blood: 'guide_request',
  profile: 'guide_availability',
  settings: 'guide_two_step',
  messages: 'guide_after_accept',
}
export const WELCOME_ACTIONS_MAX = 4

function situation({ user, profile, requests = [], notifications = [] }) {
  const signedIn = Boolean(user?.id)
  return {
    signedIn,
    incomplete: signedIn && needsProfileCompletion(profile),
    openRequests: signedIn && requests.some((r) => r.requester_id === user.id && r.status === 'PENDING'),
    unread: signedIn && notifications.some((n) => n.status === 'unread'),
  }
}

/** Up to 4 action ids for the welcome list, from what is going on right now. */
export function welcomeActions(context = {}, page = 'other') {
  const now = situation(context)
  let ids
  if (!now.signedIn) ids = ['how_to_use', 'eligibility', 'blood_banks', 'sign_in']
  else if (now.incomplete) ids = ['complete_profile', 'how_to_use', 'eligibility', 'blood_banks']
  else {
    ids = [
      PAGE_TIP[page],
      now.unread && 'open_alerts',
      now.openRequests && 'request_status',
      'find_donors',
      'emergency_request',
      'eligibility',
      'blood_banks',
    ]
  }
  return [...new Set(ids.filter((id) => id && SUGGESTION_ACTIONS[id] && PAGE_OF_ACTION[id] !== page))].slice(0, WELCOME_ACTIONS_MAX)
}

/** One short line under the greeting (an English key), or ''. */
export function welcomeHint(context = {}, page = 'other') {
  const now = situation(context)
  if (!now.signedIn) return ''
  if (now.incomplete) return CONTEXT_HINTS.profile_incomplete
  if (now.unread) return CONTEXT_HINTS.unread_alerts
  if (now.openRequests) return CONTEXT_HINTS.open_requests
  return CONTEXT_HINTS[page] || ''
}

/** The first name to greet someone with, from their profile (never stored or sent). */
export function firstName(profile) {
  const name = String(profile?.full_name || '').trim().split(/\s+/)[0] || ''
  return name.slice(0, 40)
}

/** The latest known status of a request the assistant sent, from AuthContext's `requests`. */
export function trackedStatus(item, requests = []) {
  return requests.find((r) => r.id === item.id)?.status || item.status || 'PENDING'
}
