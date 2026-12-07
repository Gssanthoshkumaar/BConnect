// The assistant's local understanding (src/lib/chatAgent.js) and its two
// conversations (src/lib/chatFlows.js): pure functions, no network.
import { describe, expect, it } from 'vitest'
import {
  detectIntent,
  findBloodGroup,
  findBloodPath,
  findCity,
  parseLastDonation,
  parseSex,
  parseYesNo,
  safetyLevel,
  wantsToStop,
} from '../lib/chatAgent.js'
import { continueFlow, startEligibility, startRequest } from '../lib/chatFlows.js'
import { FLOW_TEXT } from '../data/chatbotContent.js'

const profile = { id: 'me', full_name: 'Kabilan V', blood_group: 'O+', phone_number: '+919800000001', date_of_birth: '1995-01-01', city: 'Chennai' }
const donors = [
  { id: 'd1', name: 'Ravi', blood_group: 'O+', city: 'Chennai', availability: 'Available' },
  { id: 'd2', name: 'Meena', blood_group: 'O-', city: 'Chennai', availability: 'Available' },
]
const ctx = { user: { id: 'me' }, profile, donors, requests: [] }

// Runs a conversation through a list of answers; returns the last result.
function answer(start, answers, context = ctx) {
  let result = start
  for (const text of answers) result = continueFlow(result.convo, text, context)
  return result
}

describe('safety comes first', () => {
  it('marks danger as an emergency and health conditions for a doctor', () => {
    for (const text of ['I have chest pain', 'my mother fainted', 'he is not breathing', 'there was an accident', 'heavy bleeding', 'நெஞ்சு வலி']) {
      expect(safetyLevel(text)).toBe('emergency')
    }
    for (const text of ['Can I donate if I have diabetes?', 'I am pregnant', 'I take blood pressure tablets', 'had malaria last year', 'I have HIV', 'சர்க்கரை நோய் உள்ளது']) {
      expect(safetyLevel(text)).toBe('doctor')
    }
    for (const text of ['How often can I donate?', 'Can O- give to A+?', 'find donors in Chennai', '']) {
      expect(safetyLevel(text)).toBeNull()
    }
  })
})

describe('understanding plain words', () => {
  it('reads blood groups, cities and time since the last donation', () => {
    expect(findBloodGroup('need o positive')).toBe('O+')
    expect(findBloodGroup('AB-ve donor')).toBe('AB-')
    expect(findBloodGroup('b neg')).toBe('B-')
    expect(findBloodGroup('a donor')).toBe('')
    expect(findCity('donors in trichy please')).toBe('Tiruchirappalli')
    expect(findCity('blood needed in Chennai today')).toBe('Chennai')
    expect(parseLastDonation('5 months ago')).toBe(150)
    expect(parseLastDonation('two weeks')).toBe(14)
    expect(parseLastDonation('last year')).toBe(365)
    expect(parseLastDonation('never')).toBe('never')
    expect(parseLastDonation('3 months ago, no problems')).toBe(90)
    expect(parseLastDonation('hmm')).toBeNull()
    expect(parseYesNo('Yes, I did')).toBe(true)
    expect(parseYesNo('nope')).toBe(false)
    expect(parseYesNo('maybe')).toBeNull()
    expect(parseSex('female')).toBe('female')
    expect(parseSex('I am a man')).toBe('male')
    expect(wantsToStop('never mind')).toBe(true)
  })

  it('turns requests into actions, and leaves how-to and situation questions alone', () => {
    expect(detectIntent('my father needs O+ blood in Chennai')).toEqual({ type: 'request', bloodGroup: 'O+', city: 'Chennai' })
    expect(detectIntent('find B+ donors in trichy')).toEqual({ type: 'find', bloodGroup: 'B+', city: 'Tiruchirappalli' })
    expect(detectIntent('did i can give blood')).toEqual({ type: 'eligibility' })
    expect(detectIntent('Am I eligible to donate?')).toEqual({ type: 'eligibility' })
    expect(detectIntent('open settings')).toEqual({ type: 'nav', target: 'open_settings' })
    expect(detectIntent('switch to tamil')).toEqual({ type: 'language', code: 'ta' })
    expect(detectIntent('what is the status of my requests')).toEqual({ type: 'status' })
    expect(detectIntent('how do I request blood?')).toBeNull()
    expect(detectIntent('Can I donate after a cold?')).toBeNull()
    expect(detectIntent('Can O- give to A+?')).toBeNull()
    expect(findBloodPath({ bloodGroup: 'B+', city: 'Madurai' })).toBe('/find-blood?group=B%2B&city=Madurai')
    expect(findBloodPath({ bloodGroup: 'nope' })).toBe('/find-blood')
  })
})

describe('"Can I donate?" questions', () => {
  it('asks one question at a time and ends as soon as the answer is clear', () => {
    const start = startEligibility()
    expect(start.messages[0].key).toBe(FLOW_TEXT.askLast)
    const ok = answer(start, ['never', '25', '62', 'no'])
    expect(ok.convo).toBeNull()
    expect(ok.messages[0].key).toBe(FLOW_TEXT.mayDonate)

    const young = answer(start, ['never', '16'])
    expect(young.convo).toBeNull()
    expect(young.messages[0].key).toMatch(/18 to 65/)

    const light = answer(start, ['a year ago', '30', '40 kg'])
    expect(light.messages[0].key).toMatch(/45 kg/)
  })

  it('works out the gap from the time and, between 3 and 4 months, from sex', () => {
    const start = startEligibility()
    const soon = answer(start, ['6 weeks ago'])
    expect(soon.messages[0]).toMatchObject({ key: FLOW_TEXT.tooSoonBoth, vars: { men: 7, women: 12 } })
    const between = answer(start, ['100 days ago'])
    expect(between.convo.step).toBe('sex')
    expect(answer(start, ['100 days ago', 'woman']).messages[0]).toMatchObject({ key: FLOW_TEXT.tooSoonWomen, vars: { weeks: 3 } })
    expect(answer(start, ['100 days ago', 'man']).convo.step).toBe('age')
  })

  it('sends any health event to a doctor and re-asks an unclear answer', () => {
    const start = startEligibility()
    const fever = answer(start, ['never', '30', '70', 'I had a fever last week'])
    expect(fever.messages[0]).toMatchObject({ key: FLOW_TEXT.checkWithDoctor, safety: 'doctor' })
    // At any step, not only the last one.
    expect(answer(start, ['never', '30', 'I had a fever last week']).messages[0].safety).toBe('doctor')
    const unclear = answer(start, ['never', 'not sure'])
    expect(unclear.convo.step).toBe('age')
    expect(unclear.messages[0]).toMatchObject({ key: FLOW_TEXT.askAge, prefix: FLOW_TEXT.notCaught })
  })

  it('stops on "stop" and leaves for a new question', () => {
    const start = startEligibility()
    expect(continueFlow(start.convo, 'stop').messages[0].key).toBe(FLOW_TEXT.stopped)
    expect(continueFlow(start.convo, 'Which hospitals in Chennai have a blood bank?').leave).toBe(true)
  })
})

describe('"I need blood" questions', () => {
  it('tells a visitor to sign in and an unfinished profile to finish first', () => {
    expect(startRequest({}, {}).messages[0]).toMatchObject({ kind: 'emergency', mode: 'preview' })
    expect(startRequest({}, { ...ctx, profile: { id: 'me', full_name: 'K' } }).messages[0].suggestions).toEqual(['complete_profile'])
  })

  it('asks only what is missing, checks each answer, and ends with a card to confirm', () => {
    const start = startRequest({ bloodGroup: 'O+', city: 'Chennai' }, ctx)
    expect(start.convo.step).toBe('hospitalName')
    const badUnits = answer(start, ['Apollo Hospitals', '0'])
    expect(badUnits.convo.step).toBe('units')
    expect(badUnits.messages[0].prefix).toMatch(/between 1 and 10/)
    const done = answer(start, ['Apollo Hospitals', '2', 'within 6 hours'])
    expect(done.convo).toBeNull()
    expect(done.messages[0]).toMatchObject({
      kind: 'confirm',
      status: 'open',
      count: 2,
      form: { bloodGroup: 'O+', city: 'Chennai', hospitalName: 'Apollo Hospitals', units: '2', urgency: 'Urgent (within 6 hours)' },
    })
    // Nothing personal is kept in the conversation.
    expect(JSON.stringify(done)).not.toMatch(/9800000001|Kabilan/)
  })

  it('offers the profile city and says so when no donor matches', () => {
    const start = startRequest({}, ctx)
    const city = continueFlow(start.convo, 'AB-', ctx)
    expect(city.messages[0].replies).toEqual(['Chennai'])
    // AB- can receive from O-, so only an O+ donor leaves nobody to ask.
    const none = answer(start, ['AB-', 'Chennai', 'GH', '1', 'now'], { ...ctx, donors: [donors[0]] })
    expect(none.messages[0]).toMatchObject({ kind: 'emergency', mode: 'no_donors' })
  })
})
