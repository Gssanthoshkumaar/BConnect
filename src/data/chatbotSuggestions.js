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

// An answer may also flag a health risk, and may offer one action with the
// details the person typed ("find O+ donors in Trichy"). The browser shows the
// action as a button: it never runs until the person taps it.
export const SAFETY_LEVELS = ['doctor', 'emergency']
export const ACTION_IDS = ['find_donors', 'emergency_request']
const GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-']

/** 'doctor', 'emergency' or ''. */
export function cleanSafety(value) {
  return SAFETY_LEVELS.includes(value) ? value : ''
}

/** { id, bloodGroup, city } with only allowed values, or null. */
export function cleanAction(value) {
  if (!value || typeof value !== 'object' || !ACTION_IDS.includes(value.id)) return null
  const bloodGroup = GROUPS.includes(value.bloodGroup) ? value.bloodGroup : ''
  // A place name only: letters (any script), spaces, dots and hyphens.
  const city = typeof value.city === 'string' ? value.city.trim().slice(0, 60) : ''
  return { id: value.id, bloodGroup, city: /^[\p{L}][\p{L}\p{M} .'-]{1,59}$/u.test(city) ? city : '' }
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
