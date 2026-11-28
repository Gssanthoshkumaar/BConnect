/**
 * B Connect — Smart AI Blood Assistant client API.
 * Calls the server-side /api/chatbot endpoint (no API keys in frontend code)
 * and integrates with Supabase P2P donation requests + Realtime updates.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient.js'
import { compatibleDonorGroups, isValidBloodGroup } from './utils.js'
import { MAX_DONORS_PER_SEND, sendDonationRequest } from './p2pApi.js'
import { normalisePhone, phonePattern } from './validation.js'

export const DEFAULT_QUICK_ACTIONS = [
  'Am I eligible to donate?',
  'How to use B Connect?',
  'Emergency blood request',
  'Nearby blood banks',
]

export async function askChatbot(message, history = [], language = 'en') {
  const trimmed = String(message || '').trim()
  if (!trimmed || trimmed.length > 800) {
    return {
      answer: language === 'ta'
        ? '1 முதல் 800 எழுத்துகளுக்குள் ஒரு செய்தியை உள்ளிடவும்.'
        : 'Please enter a message between 1 and 800 characters.',
      suggestions: DEFAULT_QUICK_ACTIONS,
    }
  }

  try {
    const res = await fetch('/api/chatbot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: trimmed,
        language: language === 'ta' ? 'ta' : 'en',
        history: history.slice(-8).map((m) => ({
          role: m.role === 'user' ? 'user' : 'bot',
          text: String(m.text || '').slice(0, 800),
        })),
      }),
    })

    const data = await res.json().catch(() => ({}))
    if (res.status === 429) {
      return {
        answer: data.error || (language === 'ta'
          ? 'அதிக கோரிக்கைகள் அனுப்பப்பட்டுள்ளன. சற்று நேரம் காத்திருக்கவும்.'
          : 'Too many requests right now. Please wait a moment before trying again.'),
        suggestions: ['How to use B Connect?', 'Nearby blood banks'],
      }
    }
    if (!res.ok && !data.answer) {
      return {
        answer: language === 'ta'
          ? 'இப்போது AI உதவியாளரைத் தொடர்பு கொள்ள முடியவில்லை. கீழே உள்ள வழிகாட்டி விருப்பங்களைப் பயன்படுத்தவும்.'
          : 'Could not reach the AI assistant right now. You can still use the guided quick actions below.',
        suggestions: DEFAULT_QUICK_ACTIONS,
      }
    }

    return {
      answer: data.answer || '',
      suggestions: Array.isArray(data.suggestions) && data.suggestions.length
        ? data.suggestions.slice(0, 4)
        : DEFAULT_QUICK_ACTIONS,
    }
  } catch {
    return {
      answer: language === 'ta'
        ? 'இணைய இணைப்பில் சிக்கல் உள்ளது. மீண்டும் முயற்சிக்கவும்.'
        : 'Network error reaching the assistant. Please check your connection and try again.',
      suggestions: DEFAULT_QUICK_ACTIONS,
    }
  }
}

/**
 * Educational blood donation eligibility helper.
 * Never guarantees eligibility or replaces medical officer screening.
 */
export function evaluateDonationEligibility({ age, weightKg, daysSinceLastDonation, hasHealthRisk }) {
  const numAge = Number(age)
  const numWeight = Number(weightKg)
  const numDays = daysSinceLastDonation === 'never' ? 999 : Number(daysSinceLastDonation)

  const reasons = []
  if (!Number.isFinite(numAge) || numAge < 18 || numAge > 65) {
    reasons.push('General whole-blood guidelines require donors to be 18–65 years old.')
  }
  if (!Number.isFinite(numWeight) || numWeight < 45) {
    reasons.push('Minimum recommended weight for blood donation is typically 45 kg.')
  }
  if (!Number.isFinite(numDays) || numDays < 90) {
    reasons.push('In India, a minimum gap of 90 days (3 months) between whole-blood donations is commonly recommended.')
  }
  if (hasHealthRisk) {
    reasons.push('Recent fever, infection, medication, surgery, pregnancy, or a tattoo/piercing within 6 months may temporarily defer donation.')
  }

  return {
    mayBeEligible: reasons.length === 0,
    reasons,
    disclaimer:
      'Educational guidance only — this does not guarantee eligibility or replace the mandatory medical screening and hemoglobin check at the blood bank.',
  }
}

/**
 * Validates emergency blood request fields collected by the chatbot.
 */
export function validateEmergencyRequest(form) {
  if (!isValidBloodGroup(form.bloodGroup)) return 'Select a valid blood group (e.g., O+, A-, AB+).'
  if (!form.city || form.city.trim().length < 2 || form.city.trim().length > 80) {
    return 'Enter a valid city or district (2–80 characters).'
  }
  if (!form.hospitalName || form.hospitalName.trim().length < 2 || form.hospitalName.trim().length > 160) {
    return 'Enter a valid hospital name (2–160 characters).'
  }
  const units = Number(form.units)
  if (!Number.isInteger(units) || units < 1 || units > 10) {
    return 'Enter number of units between 1 and 10.'
  }
  if (!['Immediate (within 2 hours)', 'Urgent (within 6 hours)', 'Today (within 24 hours)'].includes(form.urgency)) {
    return 'Select the required urgency.'
  }
  const phone = normalisePhone(form.contactInfo || '')
  if (!phonePattern.test(phone)) {
    return 'Enter a valid contact phone number (e.g. +919876543210).'
  }
  if (!form.verificationNote || form.verificationNote.trim().length < 5 || form.verificationNote.trim().length > 200) {
    return 'Provide brief request verification details (e.g. patient ward/case note, 5–200 chars).'
  }
  return ''
}

function urgencyToIso(urgency) {
  const hours = urgency.includes('2 hours') ? 2 : urgency.includes('6 hours') ? 6 : 24
  return new Date(Date.now() + hours * 3600_000).toISOString()
}

/**
 * Finds compatible opted-in donors (exact city first, expanding radius to other cities if needed)
 * and submits secure person-to-person requests via Supabase send_donation_request RPC.
 * Never exposes donor contact information publicly.
 */
export async function submitEmergencyBloodRequest(form, { user, donors = [], accessToken = '' } = {}) {
  const errorMsg = validateEmergencyRequest(form)
  if (errorMsg) throw new Error(errorMsg)

  if (!isSupabaseConfigured || !user?.id) {
    return {
      mode: 'preview',
      submittedRequests: [],
      matchedCount: 0,
      expandedRadius: false,
      message: 'Sign in with a configured Supabase account to send live requests to verified donors.',
    }
  }

  const allowedGroups = compatibleDonorGroups(form.bloodGroup)
  const targetCity = form.city.trim().toLowerCase()

  const pool = donors.filter(
    (d) => d.id !== user.id && d.availability === 'Available' && allowedGroups.includes(d.blood_group),
  )

  const localMatches = pool.filter((d) => (d.city || '').trim().toLowerCase() === targetCity)
  const expandedRadius = localMatches.length === 0 && pool.length > 0

  const ranked = [...pool].sort((a, b) => {
    const aLocal = Number((a.city || '').trim().toLowerCase() === targetCity)
    const bLocal = Number((b.city || '').trim().toLowerCase() === targetCity)
    if (aLocal !== bLocal) return bLocal - aLocal
    const aExact = Number(a.blood_group === form.bloodGroup)
    const bExact = Number(b.blood_group === form.bloodGroup)
    if (aExact !== bExact) return bExact - aExact
    return Number(Boolean(b.verified)) - Number(Boolean(a.verified))
  })

  const chosen = ranked.slice(0, MAX_DONORS_PER_SEND)
  if (!chosen.length) {
    return {
      mode: 'no_donors',
      submittedRequests: [],
      matchedCount: 0,
      expandedRadius: false,
      message: 'No opted-in available donors matched right now. Please contact a nearby verified blood bank or call 112 / 108.',
    }
  }

  const safeNote = `[${form.urgency}] Contact: ${normalisePhone(form.contactInfo)} | Verification: ${form.verificationNote.trim()}`.slice(0, 500)
  const neededBy = urgencyToIso(form.urgency)

  const submittedRequests = []
  for (const donor of chosen) {
    const row = await sendDonationRequest(
      {
        donorId: donor.id,
        bloodGroup: form.bloodGroup,
        units: Number(form.units),
        hospitalName: form.hospitalName.trim(),
        city: form.city.trim(),
        neededBy,
        message: safeNote,
      },
      supabase,
    )
    if (row) {
      submittedRequests.push({
        id: row.id,
        status: row.status || 'PENDING',
        donorLabel: donor.name || 'Registered donor',
        donorCity: donor.city || form.city.trim(),
        donorGroup: donor.blood_group,
      })
    }
  }

  // Trigger optional server-side Twilio SMS dispatch (non-blocking).
  if (accessToken) {
    fetch('/api/emergency-notify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        bloodGroup: form.bloodGroup,
        city: form.city.trim(),
        hospitalName: form.hospitalName.trim(),
        units: Number(form.units),
      }),
    }).catch(() => {})
  }

  return {
    mode: 'submitted',
    submittedRequests,
    matchedCount: chosen.length,
    expandedRadius,
    message: `Sent ${submittedRequests.length} secure request(s) to compatible donors. Live status updates will appear here automatically.`,
  }
}
