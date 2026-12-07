import process from 'node:process'
import { ACTION_IDS, CHAT_PAGES, MAX_SUGGESTIONS, SAFETY_LEVELS, SUGGESTION_IDS, cleanAction, cleanSafety, cleanSuggestionIds } from '../src/data/chatbotSuggestions.js'
import { bearerToken, getSupabaseUser, supabaseConfig, callUserRpc } from './supabaseAuth.js'

/**
 * Server side of B Connect Assist (POST /api/chatbot),
 * shared by the Vercel function (api/chatbot.js) and the local dev server
 * (vite.config.js).
 *
 * GEMINI_API_KEY stays on the server. Every Gemini call costs money, so the
 * endpoint answers only signed-in members, limits each account and each IP,
 * keeps the prompt and the reply short, and caches common first questions.
 */

// ---------------------------------------------------------------------------
// Rate limiting (in memory, per serverless instance)
// ---------------------------------------------------------------------------

const MAX_RATE_KEYS = 5000

// Each bucket remembers its own window, so evicting idle keys never resets a
// longer limit (an hourly SMS limit, a daily chat limit) early.
export function createRateStore(maxKeys = MAX_RATE_KEYS) {
  const buckets = new Map() // key -> { windowMs, hits: number[] (oldest first) }

  const liveHits = (key, now, windowMs) => (buckets.get(key)?.hits || []).filter((ts) => now - ts < windowMs)

  function makeRoom(now) {
    for (const [key, bucket] of buckets) {
      if (!bucket.hits.some((ts) => now - ts < bucket.windowMs)) buckets.delete(key)
    }
    // Still full of active keys: drop the least recently used.
    while (buckets.size >= maxKeys) buckets.delete(buckets.keys().next().value)
  }

  function save(key, windowMs, hits, now) {
    buckets.delete(key) // re-insert at the end: Map order doubles as LRU order
    if (!hits.length) return
    if (buckets.size >= maxKeys) makeRoom(now)
    buckets.set(key, { windowMs, hits })
  }

  // All limits must pass; a refused request is not counted against any of them.
  function check(limits, now) {
    const states = limits.map(({ key, windowMs, max }) => {
      const safeKey = String(key || 'anonymous').slice(0, 160)
      return { key: safeKey, windowMs, max, hits: liveHits(safeKey, now, windowMs) }
    })
    const blocked = states.filter((s) => s.hits.length >= s.max)
    if (blocked.length) {
      for (const s of states) save(s.key, s.windowMs, s.hits, now)
      const waits = blocked.map((s) => s.windowMs - (now - s.hits[s.hits.length - s.max]))
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil(Math.max(...waits) / 1000)) }
    }
    for (const s of states) save(s.key, s.windowMs, [...s.hits, now], now)
    return { allowed: true, retryAfterSec: 0 }
  }

  return { check, clear: () => buckets.clear(), size: () => buckets.size }
}

// Per-account limits (chat, SMS) and the coarse per-IP limit live apart, so a
// flood of unauthenticated requests cannot evict the per-account counters.
const accountLimits = createRateStore()
const ipLimits = createRateStore()

const RATE_WINDOW_MS = 60_000
const RATE_MAX_REQUESTS = 20

// windowMs/max can be tightened per caller (e.g. SMS alerts: 3 an hour).
export function checkRateLimit(clientKey, now = Date.now(), { windowMs = RATE_WINDOW_MS, max = RATE_MAX_REQUESTS } = {}) {
  return accountLimits.check([{ key: clientKey, windowMs, max }], now)
}

// Generous on purpose: Indian mobile carriers put many people behind one
// shared address (CGNAT), and signed-in members are limited per account below.
// This only blunts floods of unauthenticated calls before the Supabase check.
// Questions a member may send to Gemini per India day, counted in the
// database (migration 14) so the limit holds across server instances.
const DAILY_AI_QUESTIONS = 60

const IP_LIMIT = { windowMs: 60_000, max: 120 }
const USER_LIMITS = [
  { prefix: 'chat-min', windowMs: 60_000, max: 8 },
  { prefix: 'chat-day', windowMs: 24 * 60 * 60 * 1000, max: 60 },
]

// ---------------------------------------------------------------------------
// Answer cache: repeated first questions ("How often can I donate?") cost nothing
// ---------------------------------------------------------------------------

const CACHE_MAX = 100
const CACHE_TTL_MS = 6 * 60 * 60 * 1000
const answerCache = new Map() // key -> { body, expires }

// The page is part of the key: the instruction (and so the answer) names it.
function cacheKey(language, page, message) {
  const text = message.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').replace(/[\s?!.,।]+$/u, '').trim()
  return `${language}:${page || '-'}:${text}`
}

// A stored copy, so a caller changing its answer cannot change the cache.
const copyReply = (body) => ({ ...body, suggestions: [...body.suggestions], ...(body.action ? { action: { ...body.action } } : {}) })

function cacheGet(key, now) {
  const entry = answerCache.get(key)
  if (!entry) return null
  answerCache.delete(key)
  if (entry.expires <= now) return null
  answerCache.set(key, entry)
  return copyReply(entry.body)
}

function cacheSet(key, body, now) {
  answerCache.delete(key)
  answerCache.set(key, { body: copyReply(body), expires: now + CACHE_TTL_MS })
  while (answerCache.size > CACHE_MAX) answerCache.delete(answerCache.keys().next().value)
}

/** Clears rate limits and the answer cache (tests only). */
export function resetChatbotState() {
  accountLimits.clear()
  ipLimits.clear()
  answerCache.clear()
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const MAX_MESSAGE = 800
const HISTORY_ITEMS = 4
const HISTORY_ITEM_CHARS = 500
const HISTORY_TOTAL_CHARS = 2000

export function validateChatPayload(body) {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Invalid request payload.' }
  }
  const message = typeof body.message === 'string' ? body.message.trim() : ''
  if (!message || message.length > MAX_MESSAGE) {
    return { valid: false, error: `Message must be between 1 and ${MAX_MESSAGE} characters.` }
  }
  const language = body.language === 'ta' ? 'ta' : 'en'
  // Only a known page name; anything else is ignored, never echoed to the model.
  const page = CHAT_PAGES.includes(body.page) ? body.page : null

  // Keep the newest turns only, within a fixed character budget.
  const usable = (Array.isArray(body.history) ? body.history : [])
    .filter((item) => item && (item.role === 'user' || item.role === 'bot') && typeof item.text === 'string' && item.text.trim())
    .slice(-HISTORY_ITEMS)
    .map((item) => ({ role: item.role, text: item.text.trim().slice(0, HISTORY_ITEM_CHARS) }))
  const history = []
  let total = 0
  for (let i = usable.length - 1; i >= 0; i -= 1) {
    if (total + usable[i].text.length > HISTORY_TOTAL_CHARS) break
    total += usable[i].text.length
    history.unshift(usable[i])
  }

  return { valid: true, message, language, history, page }
}

/**
 * Gemini contents: must start with a user turn and alternate user/model, with
 * the new question last. Leading model turns are dropped and consecutive
 * turns from the same side are merged.
 */
export function buildContents(history, message) {
  const turns = [
    ...history.map((item) => ({ role: item.role === 'bot' ? 'model' : 'user', text: item.text })),
    { role: 'user', text: message },
  ]
  while (turns[0].role !== 'user') turns.shift()
  const merged = []
  for (const turn of turns) {
    const last = merged[merged.length - 1]
    if (last && last.role === turn.role) last.text += `\n\n${turn.text}`
    else merged.push({ ...turn })
  }
  return merged.map((turn) => ({ role: turn.role, parts: [{ text: turn.text }] }))
}

// ---------------------------------------------------------------------------
// Gemini
// ---------------------------------------------------------------------------

const DEFAULT_MODEL = 'gemini-3.8-flash'
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models'
const GEMINI_TIMEOUT_MS = 10_000
const MAX_ANSWER_CHARS = 1200

const DEFAULT_SUGGESTION_IDS = ['eligibility', 'find_donors']
const OFFLINE_SUGGESTION_IDS = ['eligibility', 'blood_banks']

const TEXT = {
  en: {
    offline: 'I can’t answer typed questions just now. The options in this chat still work: checking if you can donate, finding blood banks, and getting around B Connect.',
    sorry: 'Sorry, I couldn’t answer that just now. Please try again, or pick one of the options.',
    language: 'Answer in simple English. If the user writes in Tamil, answer in Tamil.',
  },
  ta: {
    offline: 'இப்போது தட்டச்சு செய்த கேள்விகளுக்கு என்னால் பதில் சொல்ல முடியாது. இந்த அரட்டையில் உள்ள விருப்பங்கள் வேலை செய்யும்.',
    sorry: 'மன்னிக்கவும், இப்போது பதில் சொல்ல முடியவில்லை. மீண்டும் முயற்சிக்கவும் அல்லது ஒரு விருப்பத்தைத் தேர்ந்தெடுக்கவும்.',
    language: 'Answer in Tamil.',
  },
}

// Short on purpose: the system instruction is sent (and billed) with every question.
const PAGE_NAMES = {
  home: 'home', find_blood: 'Find blood', request_blood: 'Request blood', dashboard: 'Dashboard',
  profile: 'Profile', messages: 'Messages', notifications: 'Notifications', settings: 'Settings',
  complete_profile: 'Complete your profile',
}

export function systemInstruction(language, page = null) {
  return [
    'You are B Connect Assist, the helper inside B Connect, a blood donation app for India. Members find compatible donors by blood group and city (Find blood), send a request directly to as many donors as they need (Request blood) and follow replies in Dashboard and Notifications. Contact details and chat open only after a donor accepts. The donation itself happens at a licensed blood bank or hospital.',
    'Rules:',
    '- Give general information only. Never promise that someone can donate; the blood bank doctor decides at screening.',
    '- Usual guidance in India: age 18 to 65, weight at least 45 kg, haemoglobin at least 12.5 g/dL, gap between whole-blood donations 3 months (men) or 4 months (women), feeling well on the day.',
    '- Never invent blood banks, hospitals, phone numbers, stock levels or donor details. Never reveal or ask for anyone\'s personal data.',
    '- Any illness, symptom, medicine, pregnancy, surgery or other health risk: say briefly that a doctor or the blood bank\'s doctor must decide, and set "safety" to "doctor". Someone in danger now (chest pain, heavy bleeding, fainting, an accident): tell them to call 108 or 112 now and set "safety" to "emergency".',
    '- Style: like a kind friend texting. 1 to 3 short sentences, under 50 words, plain words. No headings or lists unless the user asks for steps. At most one bold phrase. Do not start with "Certainly", "Of course" or "Great question".',
    `- ${TEXT[language].language}`,
    `- "suggestions": up to ${MAX_SUGGESTIONS} useful next steps, only from: ${SUGGESTION_IDS.join(', ')}.`,
    `- "action": only when the user wants to find donors or ask donors for blood: {"id": one of ${ACTION_IDS.join(', ')}, "bloodGroup" and "city" only if the user said them}. The app shows it as a button.`,
    ...(PAGE_NAMES[page] ? [`The user is on the ${PAGE_NAMES[page]} page.`] : []),
  ].join('\n')
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    answer: { type: 'STRING' },
    suggestions: { type: 'ARRAY', items: { type: 'STRING', enum: SUGGESTION_IDS } },
    safety: { type: 'STRING', enum: ['none', ...SAFETY_LEVELS] },
    action: {
      type: 'OBJECT',
      properties: {
        id: { type: 'STRING', enum: ACTION_IDS },
        bloodGroup: { type: 'STRING', enum: ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'] },
        city: { type: 'STRING' },
      },
      required: ['id'],
    },
  },
  required: ['answer'],
}

function geminiModel(env) {
  const name = String(env.GEMINI_MODEL || '').trim()
  return /^[a-z0-9][a-z0-9.-]{0,63}$/i.test(name) ? name : DEFAULT_MODEL
}

/** The parsed {answer, suggestions} from a Gemini response, or null if unusable. */
export function parseGeminiReply(data) {
  const text = (data?.candidates?.[0]?.content?.parts || [])
    .map((part) => (typeof part?.text === 'string' ? part.text : ''))
    .join('')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  if (!text) return null
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  const answer = typeof parsed?.answer === 'string' ? parsed.answer.trim() : ''
  if (!answer) return null
  const reply = { answer: answer.slice(0, MAX_ANSWER_CHARS), suggestions: cleanSuggestionIds(parsed.suggestions) }
  const safety = cleanSafety(parsed.safety)
  const action = cleanAction(parsed.action)
  if (safety) reply.safety = safety
  if (action) reply.action = action
  return reply
}

function hasGeminiKey(env) {
  const key = env.GEMINI_API_KEY || ''
  return Boolean(key) && key !== 'your-gemini-api-key-here'
}

export async function generateChatReply({ message, language, history = [], page = null }, env = process.env, fetchImpl = fetch, now = Date.now(), { consumeQuota } = {}) {
  const lang = language === 'ta' ? 'ta' : 'en'
  if (!hasGeminiKey(env)) {
    return { status: 200, body: { answer: TEXT[lang].offline, suggestions: [...OFFLINE_SUGGESTION_IDS], offline: true } }
  }

  const key = history.length === 0 ? cacheKey(lang, page, message) : ''
  const cached = key ? cacheGet(key, now) : null
  if (cached) return { status: 200, body: cached }

  if (consumeQuota) {
    let allowed
    try {
      allowed = await consumeQuota()
    } catch (error) {
      console.warn(`AI quota check failed: ${String(error?.message || error).slice(0, 80)}`)
      return { status: 503, body: { error: 'The assistant could not answer right now. Please try again.' } }
    }
    if (allowed !== true) {
      return { status: 429, body: { error: 'You have reached today\'s question limit. Please try again tomorrow.' } }
    }
  }

  let data
  try {
    const res = await fetchImpl(`${GEMINI_BASE}/${geminiModel(env)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction(lang, page) }] },
        contents: buildContents(history, message),
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 320,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
        },
      }),
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
    })
    if (!res.ok) {
      console.warn(`Gemini request failed with HTTP ${res.status}`)
      return { status: 502, body: { error: 'The assistant could not answer right now. Please try again.' } }
    }
    data = await res.json()
  } catch {
    return { status: 502, body: { error: 'The assistant could not answer right now. Please try again.' } }
  }

  const reply = parseGeminiReply(data)
  // Never show raw or half-finished model output; never cache a non-answer.
  if (!reply) {
    // The reason only, never the model text.
    console.warn(`Gemini reply unusable (finishReason: ${String(data?.candidates?.[0]?.finishReason || 'none').slice(0, 40)})`)
  }
  if (!reply) return { status: 200, body: { answer: TEXT[lang].sorry, suggestions: [...DEFAULT_SUGGESTION_IDS] } }
  if (key) cacheSet(key, reply, now)
  return { status: 200, body: reply }
}

// ---------------------------------------------------------------------------
// Endpoint
// ---------------------------------------------------------------------------

const respond = (status, body, headers = {}) => ({ status, body, headers })
const AUTH_REQUIRED = { error: 'Authentication required.' }
const UNAVAILABLE = { error: 'The assistant is not available right now. Please try again later.' }

function tooMany(limit) {
  const sec = limit.retryAfterSec
  const wait = sec <= 120 ? `${sec} seconds` : `${Math.ceil(sec / 60)} minutes`
  return respond(429, { error: `Too many questions. Please try again in ${wait}.` }, { 'Retry-After': String(sec) })
}

/**
 * POST /api/chatbot. Order matters for cost: the cheap per-IP limit runs
 * before the Supabase session check, and the per-account limits before Gemini.
 */
export async function handleChat({ authorization, body, ip }, env = process.env, fetchImpl = fetch, now = Date.now()) {
  const ipLimit = ipLimits.check([{ key: `ip:${ip || 'unknown'}`, ...IP_LIMIT }], now)
  if (!ipLimit.allowed) return tooMany(ipLimit)

  if (!bearerToken(authorization)) return respond(401, AUTH_REQUIRED)
  if (!supabaseConfig(env)) return respond(503, UNAVAILABLE)
  let user
  try {
    user = await getSupabaseUser(authorization, env, fetchImpl)
  } catch {
    return respond(503, UNAVAILABLE)
  }
  if (!user) return respond(401, AUTH_REQUIRED)

  const input = validateChatPayload(body)
  if (!input.valid) return respond(400, { error: input.error })

  const userLimit = accountLimits.check(USER_LIMITS.map(({ prefix, windowMs, max }) => ({ key: `${prefix}:${user.id}`, windowMs, max })), now)
  if (!userLimit.allowed) return tooMany(userLimit)

  const result = await generateChatReply(input, env, fetchImpl, now, {
    consumeQuota: () => callUserRpc('consume_ai_quota', { p_daily_limit: DAILY_AI_QUESTIONS }, authorization, env, fetchImpl),
  })
  return respond(result.status, result.body)
}
