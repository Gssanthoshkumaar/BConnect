// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { handleEmergencyNotify, validateEmergencyPayload } from '../../server/emergencyNotify.js'

const SUPABASE = 'https://example-project.supabase.co'
const env = {
  VITE_SUPABASE_URL: SUPABASE,
  VITE_SUPABASE_ANON_KEY: 'anon-key',
  TWILIO_ACCOUNT_SID: 'AC123',
  TWILIO_AUTH_TOKEN: 'secret',
  TWILIO_PHONE_NUMBER: '+10000000000',
  TWILIO_COORDINATOR_PHONE: '+919800000000',
}
const body = { bloodGroup: 'O+', city: 'Madurai', hospitalName: 'Govt Hospital', units: 2 }
const storedRequest = { id: 'r1', blood_group: 'O+', units: 2, hospital_name: 'Govt Rajaji Hospital', city: 'Madurai' }

// A fake network: Supabase (session + requests) and Twilio.
function fakeNetwork({ userOk = true, requests = [storedRequest], claim = true } = {}) {
  return vi.fn(async (url) => {
    const u = String(url)
    if (u.endsWith('/auth/v1/user')) {
      return userOk ? Response.json({ id: `user-${Math.random()}` }) : new Response('{}', { status: 401 })
    }
    if (u.includes('/rest/v1/donation_requests')) return Response.json(requests)
    if (u.endsWith('/rest/v1/rpc/claim_emergency_alert')) return Response.json(claim)
    if (u.includes('api.twilio.com')) return Response.json({ sid: 'SM1' })
    throw new Error(`unexpected ${u}`)
  })
}
const twilioCalls = (net) => net.mock.calls.filter(([url]) => String(url).includes('api.twilio.com'))

let net
beforeEach(() => { net = fakeNetwork(); vi.stubGlobal('fetch', net) })
afterEach(() => vi.unstubAllGlobals())

const call = (authorization, payload = body, e = env, n = net) => handleEmergencyNotify({ authorization, body: payload }, e, n)

describe('emergency SMS endpoint', () => {
  // Regression: any "Bearer <anything>" header was accepted, so anyone could
  // send SMS to the coordinator's phone at the owner's cost.
  it('refuses a missing or fake token without sending anything', async () => {
    expect((await call(undefined)).status).toBe(401)
    expect((await call('Bearer')).status).toBe(401)
    net = fakeNetwork({ userOk: false }); vi.stubGlobal('fetch', net)
    expect((await call('Bearer not-a-real-token')).status).toBe(401)
    expect(twilioCalls(net)).toHaveLength(0)
  })

  it('fails closed when Supabase is not configured on the server', async () => {
    const result = await call('Bearer t', body, { TWILIO_COORDINATOR_PHONE: '+91' })
    expect(result.status).toBe(503)
    expect(twilioCalls(net)).toHaveLength(0)
  })

  it('checks the input', () => {
    expect(validateEmergencyPayload(body)).toBe('')
    expect(validateEmergencyPayload({ ...body, bloodGroup: 'Z+' })).toMatch(/blood group/)
    expect(validateEmergencyPayload({ ...body, city: '' })).toMatch(/city/)
    expect(validateEmergencyPayload({ ...body, hospitalName: 'x'.repeat(121) })).toMatch(/hospital name/)
    expect(validateEmergencyPayload({ ...body, units: 11 })).toMatch(/1 to 10/)
    expect(validateEmergencyPayload({ ...body, units: 1.5 })).toMatch(/whole number/)
  })

  it('sends nothing unless the person just sent a matching request', async () => {
    net = fakeNetwork({ requests: [] }); vi.stubGlobal('fetch', net)
    const result = await call('Bearer real')
    expect(result.status).toBe(403)
    expect(twilioCalls(net)).toHaveLength(0)
    // The request lookup runs with the caller's own token (RLS: own rows only).
    const [url, init] = net.mock.calls.find(([u]) => String(u).includes('/rest/v1/donation_requests'))
    expect(init.headers.Authorization).toBe('Bearer real')
    expect(String(url)).toContain('status=eq.PENDING')
  })

  it('sends one SMS built from the stored request, not from the browser', async () => {
    const result = await call('Bearer real', { ...body, hospitalName: 'Anything typed' })
    expect(result.status).toBe(200)
    expect(result.body.sms.sent).toBe(true)
    const [, init] = twilioCalls(net)[0]
    expect(decodeURIComponent(init.body.replace(/\+/g, ' '))).toContain('Govt Rajaji Hospital, Madurai')
  })

  // The database allows one alert per member per hour (migration 14), across
  // every server instance, and marks the request so it is never sent twice.
  it('claims the alert in the database before sending, and sends nothing if refused', async () => {
    const result = await call('Bearer real')
    expect(result.status).toBe(200)
    const [, init] = net.mock.calls.find(([u]) => String(u).endsWith('/rest/v1/rpc/claim_emergency_alert'))
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ p_request_id: 'r1' })

    net = fakeNetwork({ claim: false }); vi.stubGlobal('fetch', net)
    const again = await call('Bearer real')
    expect(again.status).toBe(429)
    expect(twilioCalls(net)).toHaveLength(0)
  })

  // Regression: the alert was claimed before checking that SMS is set up, so
  // with no Twilio settings every request used up the member's hourly alert.
  it('does not claim the hourly alert when SMS is not set up', async () => {
    const noPhone = { ...env, TWILIO_COORDINATOR_PHONE: '' }
    const noTwilio = { ...env, TWILIO_AUTH_TOKEN: '' }
    for (const e of [noPhone, noTwilio]) {
      net = fakeNetwork(); vi.stubGlobal('fetch', net)
      const result = await call('Bearer real', body, e)
      expect(result.status).toBe(200)
      expect(result.body.sms.sent).toBe(false)
      expect(net.mock.calls.some(([u]) => String(u).includes('claim_emergency_alert'))).toBe(false)
      expect(twilioCalls(net)).toHaveLength(0)
    }
  })

  it('limits each account to 3 alerts an hour', async () => {
    const sameUser = vi.fn(async (url) => {
      const u = String(url)
      if (u.endsWith('/auth/v1/user')) return Response.json({ id: 'same-user' })
      if (u.includes('/rest/v1/donation_requests')) return Response.json([storedRequest])
      if (u.endsWith('/rest/v1/rpc/claim_emergency_alert')) return Response.json(true)
      return Response.json({ sid: 'SM' })
    })
    vi.stubGlobal('fetch', sameUser)
    const now = Date.now()
    for (let i = 0; i < 3; i += 1) {
      expect((await handleEmergencyNotify({ authorization: 'Bearer t', body }, env, sameUser, now + i)).status).toBe(200)
    }
    const fourth = await handleEmergencyNotify({ authorization: 'Bearer t', body }, env, sameUser, now + 10)
    expect(fourth.status).toBe(429)
    expect(fourth.headers['Retry-After']).toBeTruthy()
  })
})
