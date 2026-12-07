/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
// The two short conversations B Connect Assist can hold instead of showing a
// form: "Can I donate?" (one question at a time, stopping as soon as the
// answer is clear) and "I need blood" (asks only what is missing, then shows
// one card to confirm before anything is sent).
//
// Pure: each step takes the conversation so far and the person's answer and
// returns the next state and the bot messages to show. Messages hold English
// keys (translated when shown), never translated text or profile details.
import { BLOOD_GROUPS } from './utils.js'
import { EMERGENCY_LIMITS, URGENCY_OPTIONS, CITY_MAX, HOSPITAL_MAX, rankDonors } from './chatbotApi.js'
import { ASSISTANT_DONORS_PER_SEND } from './p2pApi.js'
import { findBloodGroup, findNumber, hospitalsIn, normalise, parseLastDonation, parseSex, parseYesNo, wantsToStop } from './chatAgent.js'
import { needsProfileCompletion } from './profileCompletion.js'
import { CONTEXT_HINTS, ELIGIBILITY_REASONS, FLOW_INTROS, FLOW_SUGGESTIONS, FLOW_TEXT } from '../data/chatbotContent.js'

const identity = (text) => text
const MEN_GAP = 90
const WOMEN_GAP = 120

// Quick replies for "When did you last give blood?" and the days each means.
const LAST_REPLIES = {
  'Never donated before': 'never',
  'Less than 3 months ago': 60,
  '3 to 4 months ago': 105,
  'More than 4 months ago': 150,
}

export const QUESTIONS = {
  last: { key: FLOW_TEXT.askLast, replies: Object.keys(LAST_REPLIES) },
  sex: { key: FLOW_TEXT.askSex, replies: ['Man', 'Woman'] },
  age: { key: FLOW_TEXT.askAge, replies: [] },
  weight: { key: FLOW_TEXT.askWeight, replies: [] },
  health: { key: FLOW_TEXT.askHealth, replies: ['Yes', 'No'] },
  bloodGroup: { key: FLOW_TEXT.askGroup, replies: BLOOD_GROUPS },
  city: { key: FLOW_TEXT.askCity, replies: [] },
  hospitalName: { key: FLOW_TEXT.askHospital, replies: [] },
  units: { key: FLOW_TEXT.askUnits, replies: ['1', '2', '3', '4'] },
  urgency: { key: FLOW_TEXT.askUrgency, replies: URGENCY_OPTIONS },
}

const REQUEST_STEPS = ['bloodGroup', 'city', 'hospitalName', 'units', 'urgency']

/** The quick reply the person picked or typed, matched in English or their language. */
function pickedReply(text, replies, t = identity) {
  const said = normalise(text)
  return replies.find((reply) => normalise(reply) === said || normalise(t(reply)) === said) || null
}

function ask(step, { prefix = '', prefixVars, replies } = {}) {
  const question = QUESTIONS[step]
  return { role: 'bot', key: question.key, prefix, prefixVars, replies: replies ?? question.replies }
}

const end = (messages) => ({ convo: null, messages })
const say = (key, extra = {}) => ({ role: 'bot', key, ...extra })
const weeksLeft = (gap, days) => Math.max(1, Math.ceil((gap - days) / 7))
// "I had a fever last month" answers the health question with a yes.
const HEALTH_EVENT = /fever|infection|surgery|operation|pregnan|tattoo|piercing|medicine|tablet|antibiotic|\bcold\b|cough|\bflu\b|காய்ச்சல்|மருந்து|மாத்திரை|அறுவை/u

// ---------------------------------------------------------------------------
// "Can I donate?"
// ---------------------------------------------------------------------------

export function startEligibility() {
  return { convo: { flow: 'eligibility', step: 'last', answers: {} }, messages: [ask('last', { prefix: FLOW_INTROS.eligibility })] }
}

function eligibilityStep(convo, text, t) {
  const { step, answers } = convo
  const next = (stepName, extra) => ({ convo: { ...convo, step: stepName, answers: { ...answers, ...extra } }, messages: [ask(stepName)] })
  const toDoctor = () => end([say(FLOW_TEXT.checkWithDoctor, { safety: 'doctor', suggestions: ['blood_banks'] })])
  // Not an answer: a health event ("I had a fever") goes to a doctor at any
  // step; anything else is asked again.
  const again = () => (HEALTH_EVENT.test(normalise(text)) ? toDoctor() : { convo, messages: [ask(step, { prefix: FLOW_TEXT.notCaught })] })

  if (step === 'last') {
    const chip = pickedReply(text, QUESTIONS.last.replies, t)
    const days = chip ? LAST_REPLIES[chip] : parseLastDonation(text)
    if (days === null) return again()
    if (days !== 'never' && days < MEN_GAP) {
      return end([say(FLOW_TEXT.tooSoonBoth, { vars: { men: weeksLeft(MEN_GAP, days), women: weeksLeft(WOMEN_GAP, days) }, suggestions: FLOW_SUGGESTIONS.eligibility })])
    }
    if (days !== 'never' && days < WOMEN_GAP) return next('sex', { days })
    return next('age', { days })
  }
  if (step === 'sex') {
    const chip = pickedReply(text, QUESTIONS.sex.replies, t)
    const sex = chip === 'Man' ? 'male' : chip === 'Woman' ? 'female' : parseSex(text)
    if (!sex) return again()
    if (sex === 'female') {
      return end([say(FLOW_TEXT.tooSoonWomen, { vars: { weeks: weeksLeft(WOMEN_GAP, answers.days) }, suggestions: FLOW_SUGGESTIONS.eligibility })])
    }
    return next('age', { sex })
  }
  if (step === 'age') {
    const age = findNumber(text)
    if (age === null || age < 1 || age > 120) return again()
    if (age < 18 || age > 65) return end([say(ELIGIBILITY_REASONS.age, { suggestions: FLOW_SUGGESTIONS.eligibility })])
    return next('weight', { age })
  }
  if (step === 'weight') {
    const weight = findNumber(text)
    if (weight === null || weight < 10 || weight > 300) return again()
    if (weight < 45) return end([say(ELIGIBILITY_REASONS.weight, { suggestions: FLOW_SUGGESTIONS.eligibility })])
    return next('health', { weight })
  }
  // step === 'health'
  const chip = pickedReply(text, QUESTIONS.health.replies, t)
  const risk = chip ? chip === 'Yes' : parseYesNo(text)
  if (risk === null) return again()
  if (risk) return toDoctor()
  return end([say(FLOW_TEXT.mayDonate, { suggestions: ['blood_banks', 'preparation'] })])
}

// ---------------------------------------------------------------------------
// "I need blood"
// ---------------------------------------------------------------------------

function nextRequestStep(form) {
  return REQUEST_STEPS.find((step) => !form[step]) || null
}

function askRequest(step, form, ctx, extra = {}) {
  if (step === 'city' && ctx.profile?.city) return ask('city', { ...extra, replies: [String(ctx.profile.city).slice(0, CITY_MAX)] })
  if (step === 'hospitalName') return ask('hospitalName', { ...extra, replies: hospitalsIn(form.city) })
  return ask(step, extra)
}

function confirmOrNoDonors(form, ctx) {
  const { ranked } = rankDonors(form, ctx.donors, ctx.user?.id, ctx.requests)
  const count = Math.min(ranked.length, ASSISTANT_DONORS_PER_SEND)
  if (!count) return end([{ role: 'bot', kind: 'emergency', mode: 'no_donors', suggestions: ['blood_banks', 'open_request_blood'] }])
  return end([{ role: 'bot', kind: 'confirm', form, count, status: 'open' }])
}

/**
 * Starts a request, with whatever the person already said ("O+ in Chennai").
 * A visitor who is not signed in, or whose profile is unfinished, is told
 * what to do first.
 */
export function startRequest(prefill = {}, ctx = {}) {
  if (!ctx.user?.id) return end([{ role: 'bot', kind: 'emergency', mode: 'preview', suggestions: ['sign_in', 'blood_banks'] }])
  if (needsProfileCompletion(ctx.profile)) return end([say(CONTEXT_HINTS.profile_incomplete, { suggestions: ['complete_profile'] })])
  const form = {
    bloodGroup: BLOOD_GROUPS.includes(prefill.bloodGroup) ? prefill.bloodGroup : '',
    city: String(prefill.city || '').trim().slice(0, CITY_MAX),
    hospitalName: '',
    units: '',
    urgency: '',
  }
  const step = nextRequestStep(form)
  return { convo: { flow: 'request', step, form }, messages: [askRequest(step, form, ctx, { prefix: FLOW_INTROS.emergency })] }
}

function requestStep(convo, text, ctx, t) {
  const { step, form } = convo
  const trimmed = String(text || '').trim()
  let value = ''
  let problem = ''
  if (step === 'bloodGroup') {
    value = pickedReply(text, BLOOD_GROUPS, t) || findBloodGroup(text)
    if (!value) problem = 'Select a valid blood group (e.g., O+, A-, AB+).'
  } else if (step === 'city') {
    value = trimmed.replace(/^(in|at|near)\s+/i, '').replace(/[.]+$/, '')
    if (value.length < 2 || value.length > CITY_MAX) problem = 'Enter a valid city or district (2–{cityMax} characters).'
  } else if (step === 'hospitalName') {
    value = trimmed.replace(/[.]+$/, '')
    if (value.length < 2 || value.length > HOSPITAL_MAX) problem = 'Enter a valid hospital name (2–{hospitalMax} characters).'
  } else if (step === 'units') {
    const units = findNumber(text)
    value = Number.isInteger(units) && units >= 1 && units <= 10 ? String(units) : ''
    if (!value) problem = 'Enter number of units between 1 and 10.'
  } else if (step === 'urgency') {
    const said = normalise(text)
    value = pickedReply(text, URGENCY_OPTIONS, t)
      || (/\b(now|immediate(ly)?|emergency|asap|right away|2 ?h)/.test(said) || /உடனடி|இப்போதே/u.test(said) ? URGENCY_OPTIONS[0]
        : /\b(urgent|6 ?h|few hours|tonight)/.test(said) || /அவசர/u.test(said) ? URGENCY_OPTIONS[1]
          : /\b(today|tomorrow|24 ?h|day)\b/.test(said) || /இன்று/u.test(said) ? URGENCY_OPTIONS[2] : '')
    if (!value) problem = 'Select the required urgency.'
  }
  if (problem) return { convo, messages: [askRequest(step, form, ctx, { prefix: problem, prefixVars: EMERGENCY_LIMITS })] }
  const nextForm = { ...form, [step]: value }
  const nextStep = nextRequestStep(nextForm)
  if (!nextStep) return confirmOrNoDonors(nextForm, ctx)
  return { convo: { ...convo, step: nextStep, form: nextForm }, messages: [askRequest(nextStep, nextForm, ctx)] }
}

// ---------------------------------------------------------------------------

/**
 * The person answered the current question. Returns { convo, messages } or,
 * when the text is clearly something else (a new question), { leave: true }
 * so the chat answers it normally.
 */
export function continueFlow(convo, text, ctx = {}, t = identity) {
  if (wantsToStop(text)) return end([say(FLOW_TEXT.stopped, { suggestions: [] })])
  const result = convo.flow === 'eligibility' ? eligibilityStep(convo, text, t) : requestStep(convo, text, ctx, t)
  // Not an answer, and it reads like a new question: leave the questions.
  const unclear = result.convo === convo
  if (unclear && (/\?\s*$/.test(String(text).trim()) || String(text).trim().length > 60)) return { convo: null, messages: [], leave: true }
  return result
}
