// The only follow-up suggestions B Connect Assist's server answers may offer,
// by id. The server asks Gemini to pick from these ids (never free text), and
// the browser turns each id into a translated pill and a local action. An
// unknown id is ignored, so model output can never become a navigation or a
// message the user did not choose. Shared by src/ (browser) and server/
// (Vercel function).
export const SUGGESTION_IDS = [
  'eligibility',
  'donation_gap',
  'blood_group',
  'preparation',
  'find_donors',
  'request_status',
  'blood_banks',
  'emergency_request',
  'how_to_use',
  // Pages the answer can point to; each opens a fixed route in the browser.
  'open_request_blood',
  'open_dashboard',
  'open_profile',
  'open_settings',
]

// After an answer the chat shows at most this many follow-ups.
export const MAX_SUGGESTIONS = 2

export function cleanSuggestionIds(value, max = MAX_SUGGESTIONS) {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((id) => SUGGESTION_IDS.includes(id)))].slice(0, max)
}

// The page a typed question was asked from, so the answer can fit it. Only
// these names are sent or accepted: never a URL, an id or anything personal.
export const CHAT_PAGES = [
  'home',
  'find_blood',
  'request_blood',
  'dashboard',
  'profile',
  'messages',
  'notifications',
  'settings',
  'complete_profile',
  'other',
]

/** The allowlisted page name for a pathname ('/find-blood' → 'find_blood'). */
export function chatPageFor(pathname = '') {
  const path = String(pathname || '')
  if (path === '/' || path === '') return 'home'
  if (path.startsWith('/messages/')) return 'messages'
  const name = path.split('/')[1]?.replace(/-/g, '_') || ''
  return CHAT_PAGES.includes(name) && name !== 'home' && name !== 'other' ? name : 'other'
}
