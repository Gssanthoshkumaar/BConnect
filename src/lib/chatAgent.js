/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
// What B Connect Assist understands in the browser, before (or instead of)
// asking the server: safety words, plain requests it can act on ("find O+
// donors in Chennai", "my father needs B+ blood"), and the answers to its own
// short questions ("5 months ago", "62 kg"). Everything here is pure, so it is
// tested on its own, costs no API call and never sends anything anywhere.
import { BLOOD_GROUPS } from './utils.js'
import { CITIES_AND_HOSPITALS } from '../data/hospitals.js'

const KNOWN_CITIES = Object.keys(CITIES_AND_HOSPITALS)
// Everyday names for the listed cities.
const CITY_ALIASES = {
  trichy: 'Tiruchirappalli', tiruchi: 'Tiruchirappalli', tuticorin: 'Thoothukudi', bengaluru: 'Bangalore',
  ooty: 'Nilgiris', kanchi: 'Kanchipuram', nagercoil: 'Kanyakumari', madras: 'Chennai', kovai: 'Coimbatore',
}

export function normalise(text) {
  return String(text || '').normalize('NFC').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()
}

// ---------------------------------------------------------------------------
// Safety: checked first on every typed message, inside conversations too.
// ---------------------------------------------------------------------------

// Someone may be in danger now: the answer is "call 108 / 112", nothing else first.
const EMERGENCY = [
  /chest pain|heart attack|stroke|seizure|\bfits?\b|convulsion/,
  /unconscious|not responding|passed out|fainted|collapsed|can'?t wake/,
  /can'?t breathe|cannot breathe|not breathing|breathless|short(ness)? of breath/,
  /(heavy|severe|a lot of|lots of|non[- ]?stop|won'?t stop|uncontrolled) bleeding|bleeding (a lot|heavily|badly|won'?t stop)/,
  /\baccident\b|\bsuicid|kill (myself|himself|herself)|end my life|overdose|poison/,
  /நெஞ்சு வலி|மயக்கம்|மூச்சு (விட|திண)|விபத்து|அதிக இரத்தப்போக்கு|தற்கொலை/u,
]

// A health condition, medicine or risk the assistant must not judge: it says
// to ask a doctor or the blood bank's doctor. Everyday things (a cold, a
// cough, sleep, food) are left to the server, which still adds that advice.
const DOCTOR = [
  /\bhiv\b|\baids\b|hepatitis|jaundice|syphilis|\bstds?\b|sexually transmitted/,
  /cancer|chemo|leukaemia|leukemia|tumou?r/,
  /diabet|insulin|\bsugar (patient|problem|level)|thyroid|epilep|asthma|thalass?a?emia|ha?emophilia|sickle cell/,
  /\bbp\b|blood pressure|hypertension|heart (disease|problem|condition|surgery)|kidney (disease|problem)|liver (disease|problem)/,
  /pregnan|breast ?feeding|miscarriage|abortion|deliver(y|ed) (a baby)?/,
  /malaria|dengue|typhoid|tuberculosis|\btb\b|covid|chikungunya/,
  /an(a)?emi[ac]|low (hb|ha?emoglobin|iron)/,
  /blood thinner|aspirin|warfarin|steroid|antibiotic|medicine|medication|tablets?|\bpills?\b|injection/,
  /surgery|operation|transfusion reaction|side effects?|dizzy|vomit|swelling|bruis/,
  /சர்க்கரை நோய்|இரத்த அழுத்தம்|கர்ப்ப|மாத்திரை|மருந்து|புற்றுநோய்|மஞ்சள் காமாலை|அறுவை/u,
]

/** 'emergency', 'doctor' or null for one typed message. */
export function safetyLevel(text) {
  const said = normalise(text)
  if (!said) return null
  if (EMERGENCY.some((pattern) => pattern.test(said))) return 'emergency'
  if (DOCTOR.some((pattern) => pattern.test(said))) return 'doctor'
  return null
}

// ---------------------------------------------------------------------------
// Blood groups, cities, numbers and time spans in plain words
// ---------------------------------------------------------------------------

const GROUP = /(?<![a-z])(ab|a|b|o)\s*(\+|-|−|positive|negative|pos\b|neg\b|\+ve|-ve|ve\b)/i

/** 'O+' for "o positive", "O+ve", "b -ve"…, or ''. */
export function findBloodGroup(text) {
  const match = String(text || '').match(GROUP)
  if (!match) return ''
  const sign = /^(\+|positive|pos|\+ve|ve)$/i.test(match[2]) ? '+' : '-'
  const group = `${match[1].toUpperCase()}${sign}`
  return BLOOD_GROUPS.includes(group) ? group : ''
}

const CITY_STOP = /\b(for|at|by|today|tomorrow|now|urgently|urgent|asap|please|hospital|blood|bank|within|before|on|with|and)\b/i

/** A city named in the text: a known city first, else the words after "in"/"near". */
export function findCity(text) {
  const said = normalise(text)
  const named = (name) => new RegExp(`(^|[^a-z])${name.toLowerCase()}([^a-z]|$)`).test(said)
  const known = KNOWN_CITIES.find(named)
  if (known) return known
  const alias = Object.keys(CITY_ALIASES).find(named)
  if (alias) return CITY_ALIASES[alias]
  const after = String(text || '').match(/\b(?:in|near|around)\s+([A-Za-z][A-Za-z .'-]{1,60})/)
  if (!after) return ''
  const words = after[1].split(CITY_STOP)[0].replace(/[.,'-]+$/, '').trim().split(/\s+/).slice(0, 3).join(' ')
  return words.length >= 2 ? words.replace(/\b[a-z]/g, (c) => c.toUpperCase()) : ''
}

const NUMBER_WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, few: 3, couple: 2 }

/** The first number in the text ("62", "62.5 kg", "two"), or null. */
export function findNumber(text) {
  const said = normalise(text)
  const digits = said.match(/\d+(?:\.\d+)?/)
  if (digits) return Number(digits[0])
  const word = said.match(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/)
  return word ? NUMBER_WORDS[word[1]] : null
}

const UNIT_DAYS = [
  [/\b(days?|d)\b|நாள்|நாட்கள்/u, 1],
  [/\b(weeks?|wks?)\b|வாரம்|வாரங்கள்/u, 7],
  [/\b(months?|mons?|mths?)\b|மாதம்|மாதங்கள்/u, 30],
  [/\b(years?|yrs?)\b|வருட|ஆண்டு/u, 365],
]

/**
 * Days since the last donation from a typed answer ("5 months ago", "two
 * weeks", "last year", "never"), 'never', or null when it is not clear.
 */
export function parseLastDonation(text) {
  const said = normalise(text)
  if (!said) return null
  if (/\byesterday\b|நேற்று/u.test(said)) return 1
  if (/\btoday\b|இன்று/u.test(said)) return 0
  if (/\blast (week)\b/.test(said)) return 7
  if (/\blast (month)\b/.test(said)) return 30
  if (/\blast (year)\b|போன வருட|கடந்த ஆண்டு/u.test(said)) return 365
  const unit = UNIT_DAYS.find(([pattern]) => pattern.test(said))
  if (!unit) return /\b(never|not yet|first time|none|no)\b|இல்லை|செய்ததில்லை|முதல் முறை/u.test(said) ? 'never' : null
  const count = findNumber(said) ?? (/\b(a|an)\b/.test(said) ? 1 : /\b(few|couple)\b/.test(said) ? NUMBER_WORDS[said.match(/\b(few|couple)\b/)[1]] : null)
  return count === null || count < 0 ? null : Math.round(count * unit[1])
}

/** true for yes, false for no, null when neither. */
export function parseYesNo(text) {
  const said = normalise(text).replace(/[.!]+$/, '')
  if (/^(yes|yeah|yep|yup|y|ya|haan|ஆம்|ஆமாம்)\b/u.test(said)) return true
  if (/^(no|nope|nah|n|none|nothing|never|not really|இல்லை)\b/u.test(said)) return false
  return null
}

/** 'male', 'female' or ''. */
export function parseSex(text) {
  const said = normalise(text)
  if (/\b(woman|female|f|lady|girl)\b|பெண்/u.test(said)) return 'female'
  if (/\b(man|male|m|gent|boy)\b|ஆண்/u.test(said)) return 'male'
  return ''
}

// ---------------------------------------------------------------------------
// What a typed message asks the assistant to do
// ---------------------------------------------------------------------------

const PAGES = [
  ['open_settings', /\bsettings?\b|அமைப்புகள்/u],
  ['open_profile', /\b(my )?profile\b|சுயவிவர/u],
  ['open_alerts', /\b(alerts?|notifications?)\b|அறிவிப்பு/u],
  ['open_dashboard', /\bdashboard\b|முகப்புப் பலகை/u],
]
const OPEN = /\b(open|go to|take me to|show( me)?|navigate to)\b|திற/u

/**
 * The action a typed message asks for, or null to answer it as a question:
 * { type: 'request' | 'find' | 'eligibility' | 'status' | 'bloodbanks' | 'nav' | 'language', ... }.
 */
export function detectIntent(text) {
  const said = normalise(text)
  if (!said || said.length > 200) return null
  const bloodGroup = findBloodGroup(text)
  const city = findCity(text)

  if (/\b(switch|change|speak|talk|reply|answer)\b.*\btamil\b|^tamil( please)?$|தமிழில்/u.test(said)) return { type: 'language', code: 'ta' }
  if (/\b(switch|change|speak|talk|reply|answer)\b.*\benglish\b|^english( please)?$|ஆங்கிலத்தில்/u.test(said)) return { type: 'language', code: 'en' }

  // Someone needs blood: start a request (asks only what is missing).
  if (/\b(need|needs|needed|require[sd]?|want|looking for|urgent(ly)?)\b.*\bblood\b|\bblood\b.*\b(needed|required|urgent(ly)?)\b|\brequest (for )?blood\b|இரத்தம் (தேவை|வேண்டும்)/u.test(said)
    && !/\bhow (do|can|to)\b/.test(said)) {
    return { type: 'request', bloodGroup, city }
  }
  if (/\b(find|search|show|look for|list|get)\b.*\bdonors?\b|தானியர்(களைத்)? (தேடு|கண்டுபிடி)/u.test(said) && !/\bhow (do|can|to)\b/.test(said)) {
    return { type: 'find', bloodGroup, city }
  }
  if (/\b(status|my requests?|requests? i sent|did (anyone|the donor|a donor) (accept|reply|answer))\b|கோரிக்கை நிலை/u.test(said)) return { type: 'status' }
  if (/\bblood ?banks?\b|இரத்த வங்கி/u.test(said) && !/\bhow (do|can|to)\b.*\b(delete|language)\b/.test(said)) return { type: 'bloodbanks', city }
  // "Can I donate?" starts the questions. "Can I donate after a cold?" asks
  // about one situation, so it is answered as a question instead.
  if (/\b(can|could|may|should|did|do) i (can |still |be able to )?(donate|give)\b|\b(am|are) (i|you) (eligible|fit|able)\b|\beligib|\bcan i be a donor\b|தானம் செய்யலாமா|கொடுக்கலாமா|தகுதி/u.test(said)
    && !/\b(after|with|while|during|since|if|because|when)\b/.test(said)) {
    return { type: 'eligibility' }
  }
  if (OPEN.test(said)) {
    const page = PAGES.find(([, pattern]) => pattern.test(said))
    if (page) return { type: 'nav', target: page[0] }
  }
  return null
}

/** "stop", "cancel", "never mind": leave the current set of questions. */
export function wantsToStop(text) {
  return /^(stop|cancel|quit|exit|never ?mind|forget it|no thanks|நிறுத்து|வேண்டாம்)\b/u.test(normalise(text))
}

/** The Find blood address for a group and a city (both optional). */
export function findBloodPath({ bloodGroup = '', city = '' } = {}) {
  const params = new URLSearchParams()
  if (BLOOD_GROUPS.includes(bloodGroup)) params.set('group', bloodGroup)
  if (city) params.set('city', city.slice(0, 80))
  const query = params.toString()
  return query ? `/find-blood?${query}` : '/find-blood'
}

/** Up to three hospitals we list for a city, for quick replies. */
export function hospitalsIn(city, max = 3) {
  const key = KNOWN_CITIES.find((name) => name.toLowerCase() === String(city || '').trim().toLowerCase())
  return key ? CITIES_AND_HOSPITALS[key].slice(0, max) : []
}
