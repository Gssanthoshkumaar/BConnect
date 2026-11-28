import { Buffer } from 'node:buffer'
import process from 'node:process'

/**
 * Server-side B Connect Smart AI Blood Assistant service.
 * Keeps GEMINI_API_KEY and optional TWILIO_* credentials strictly on the server.
 * Includes input validation, sliding-window rate limiting, and structured JSON output.
 */

const GEMINI_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent'

const RATE_WINDOW_MS = 60_000
const RATE_MAX_REQUESTS = 20
const rateBuckets = new Map()

export function checkRateLimit(clientKey, now = Date.now()) {
  const key = String(clientKey || 'anonymous').slice(0, 120)
  const hits = (rateBuckets.get(key) || []).filter((ts) => now - ts < RATE_WINDOW_MS)
  if (hits.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(key, hits)
    return { allowed: false, retryAfterSec: Math.ceil((RATE_WINDOW_MS - (now - hits[0])) / 1000) }
  }
  hits.push(now)
  rateBuckets.set(key, hits)
  return { allowed: true, retryAfterSec: 0 }
}

const DEFAULT_SUGGESTIONS_EN = [
  'Am I eligible to donate?',
  'How often can I donate?',
  'Find nearby donors',
  'Check my request status',
]

const DEFAULT_SUGGESTIONS_TA = [
  'நான் இரத்த தானம் செய்ய தகுதியானவரா?',
  'எத்தனை நாட்களுக்கு ஒருமுறை தானம் செய்யலாம்?',
  'அருகிலுள்ள தானியர்களைக் காண்க',
  'என் கோரிக்கை நிலையைப் பார்',
]

const SYSTEM_PROMPT = `You are "B Connect Smart AI Blood Assistant" for B Connect, a blood donation coordination platform in India (primarily Tamil Nadu & Bangalore).

RESPONSE FORMAT — ALWAYS return valid JSON with this exact schema:
{
  "answer": "Clear, empathetic, concise response (2-4 sentences). Use **bold** sparingly for key facts.",
  "suggestions": ["Suggestion 1", "Suggestion 2", "Suggestion 3"]
}

STRICT SAFETY & ACCURACY RULES:
1. NEVER guarantee donation eligibility or replace medical screening. Always state that final eligibility is determined by the blood bank / medical officer at donation time.
2. NEVER invent or fabricate blood bank names, phone numbers, addresses, stock counts, or donor contact details.
3. NEVER expose private donor phone numbers, emails, or addresses.
4. For medical emergencies, always remind the user to call **112** (Emergency) or **108** (Ambulance) immediately.
5. Language:
   - If the user's preferred language is Tamil ("ta") OR they write in Tamil, reply with BOTH "answer" and "suggestions" in Tamil.
   - Otherwise, reply in simple, clear English.
6. "suggestions": Always provide 2 to 4 relevant, context-aware clickable next actions (short, 3-7 words each) that naturally follow the conversation, such as:
   - "How often can I donate?"
   - "What is my blood group?"
   - "Find nearby donors"
   - "Check my request status"
   - "Blood donation preparation"
   - "Contact a blood bank"
   - "Emergency blood request"

APP KNOWLEDGE:
- B Connect connects patients/requesters directly with opted-in blood donors.
- Donor search (/find-blood): filter by patient's blood group and city; shows compatible donors without exposing private contact details.
- Request blood (/request-blood): select up to 3 compatible donors per send, enter hospital, city, units, and deadline.
- Request tracking (/dashboard & /notifications): real-time status (Waiting/Pending, Accepted, Declined, Closed). Once a donor accepts, both parties can view contact details and chat.
- Donation eligibility (general educational guidance only): age 18–65, weight ≥45 kg, minimum 56 days (8 weeks) gap for men / 90 days recommended in India between whole blood donations, good general health, no fever/infection, no recent major surgery or tattoo/piercing within 6 months.`

export function validateChatPayload(body) {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Invalid request payload.' }
  }
  const message = typeof body.message === 'string' ? body.message.trim() : ''
  if (!message || message.length > 800) {
    return { valid: false, error: 'Message must be between 1 and 800 characters.' }
  }
  const language = body.language === 'ta' ? 'ta' : 'en'
  const rawHistory = Array.isArray(body.history) ? body.history.slice(-8) : []
  const history = rawHistory
    .filter((item) => item && (item.role === 'user' || item.role === 'bot') && typeof item.text === 'string')
    .map((item) => ({ role: item.role, text: item.text.slice(0, 800) }))

  return { valid: true, message, language, history }
}

function parseGeminiJson(raw, language) {
  const fallbackSuggestions = language === 'ta' ? DEFAULT_SUGGESTIONS_TA : DEFAULT_SUGGESTIONS_EN
  try {
    const match = String(raw || '').match(/\{[\s\S]*\}/)
    if (match) {
      const parsed = JSON.parse(match[0])
      const answer = typeof parsed.answer === 'string' && parsed.answer.trim() ? parsed.answer.trim() : ''
      const suggestions = Array.isArray(parsed.suggestions)
        ? parsed.suggestions.filter((s) => typeof s === 'string' && s.trim()).slice(0, 4)
        : []
      if (answer) {
        return {
          answer,
          suggestions: suggestions.length >= 2 ? suggestions : fallbackSuggestions.slice(0, 3),
        }
      }
    }
  } catch {
    // Fall through to plain text fallback
  }
  return {
    answer: String(raw || '').trim() || (language === 'ta'
      ? 'மன்னிக்கவும், இப்போது பதிலளிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
      : 'Sorry, I could not generate a response right now. Please try again.'),
    suggestions: fallbackSuggestions.slice(0, 3),
  }
}

export async function generateChatReply({ message, language, history }, env = process.env) {
  const apiKey = env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY || ''
  if (!apiKey || apiKey === 'your-gemini-api-key-here') {
    return {
      status: 200,
      body: {
        answer: language === 'ta'
          ? 'AI உதவியாளர் தற்போது ஆஃப்லைனில் உள்ளது. அடிப்படை வழிகாட்டுதலுக்கு கீழே உள்ள விருப்பங்களைப் பயன்படுத்தவும்.'
          : 'The AI assistant is currently running in offline guide mode. Use the quick actions below for guided screening, app help, emergency requests, and nearby blood banks.',
        suggestions: language === 'ta' ? DEFAULT_SUGGESTIONS_TA : DEFAULT_SUGGESTIONS_EN,
        offline: true,
      },
    }
  }

  const contents = [
    { role: 'user', parts: [{ text: `${SYSTEM_PROMPT}\n\nCurrent UI language: ${language === 'ta' ? 'Tamil (ta)' : 'English (en)'}` }] },
    {
      role: 'model',
      parts: [{
        text: JSON.stringify({
          answer: 'Understood. I will respond strictly in the JSON format with safe, accurate guidance.',
          suggestions: DEFAULT_SUGGESTIONS_EN.slice(0, 3),
        }),
      }],
    },
    ...history.map((m) => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: m.text }],
    })),
    { role: 'user', parts: [{ text: message }] },
  ]

  try {
    const res = await fetch(`${GEMINI_URL}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents,
        generationConfig: {
          temperature: 0.5,
          maxOutputTokens: 1024,
        },
      }),
    })

    if (!res.ok) {
      return {
        status: 502,
        body: {
          error: 'AI service temporarily unavailable.',
          answer: language === 'ta'
            ? 'AI சேவையுடன் இணைக்க முடியவில்லை. சற்று நேரத்தில் மீண்டும் முயற்சிக்கவும்.'
            : 'Could not reach the AI service right now. Please try again or use a quick action below.',
          suggestions: language === 'ta' ? DEFAULT_SUGGESTIONS_TA : DEFAULT_SUGGESTIONS_EN,
        },
      }
    }

    const data = await res.json()
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
    return { status: 200, body: parseGeminiJson(raw, language) }
  } catch {
    return {
      status: 502,
      body: {
        error: 'Network error reaching AI service.',
        answer: language === 'ta'
          ? 'இணைய இணைப்பில் சிக்கல் உள்ளது. மீண்டும் முயற்சிக்கவும்.'
          : 'Network error reaching the AI service. Please try again.',
        suggestions: language === 'ta' ? DEFAULT_SUGGESTIONS_TA : DEFAULT_SUGGESTIONS_EN,
      },
    }
  }
}

/**
 * Optional server-side Twilio SMS dispatcher.
 * Only sends if TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER
 * are configured on the server. Never exposes credentials to the browser.
 */
export async function sendTwilioAlert({ to, message }, env = process.env) {
  const sid = env.TWILIO_ACCOUNT_SID
  const token = env.TWILIO_AUTH_TOKEN
  const from = env.TWILIO_PHONE_NUMBER
  if (!sid || !token || !from || !to || !message) {
    return { sent: false, reason: 'twilio_not_configured' }
  }

  const auth = Buffer.from(`${sid}:${token}`).toString('base64')
  const params = new URLSearchParams({
    To: String(to).trim(),
    From: String(from).trim(),
    Body: String(message).slice(0, 320),
  })

  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  })

  if (!res.ok) {
    return { sent: false, reason: `twilio_http_${res.status}` }
  }
  const data = await res.json()
  return { sent: true, sid: data.sid }
}
