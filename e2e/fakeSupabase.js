/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
// A stand-in for the Supabase project, served through Playwright's network
// interception. The app is built against a fake project URL, so the real
// project is never contacted and no real account or data is touched.

export const FAKE_URL = 'https://e2e-test.supabase.co'
export const PASSWORD = 'correct-horse-9'
export const TOTP_CODE = '123456'

const b64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
const now = () => Math.floor(Date.now() / 1000)

function accessToken(user, aal) {
  const payload = {
    sub: user.id, email: user.email, role: 'authenticated', aud: 'authenticated', aal,
    amr: aal === 'aal2' ? [{ method: 'totp', timestamp: now() }, { method: 'password', timestamp: now() }] : [{ method: 'password', timestamp: now() }],
    session_id: 'e2e-session', iat: now(), exp: now() + 3600,
  }
  return `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url(payload)}.${Buffer.from('e2e-signature').toString('base64url')}`
}

export function createBackend({ withTwoStep = false, incomingRequest = false, googleAccount = false } = {}) {
  const user = {
    id: '00000000-0000-4000-8000-000000000001',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'asha@example.com',
    email_confirmed_at: '2026-11-01T00:00:00Z',
    created_at: '2026-11-01T00:00:00Z',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { full_name: 'Asha K' },
    factors: withTwoStep ? [{ id: 'factor-1', factor_type: 'totp', status: 'verified', friendly_name: 'Authenticator app', created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z' }] : [],
  }
  return {
    user,
    aal: 'aal1',
    // A Google sign-up starts with only a name and an email.
    profile: googleAccount
      ? { id: user.id, email: user.email, full_name: 'Asha K', phone_number: '', blood_group: null, date_of_birth: null, country: 'India', state: '', city: '', availability: 'Unavailable', donation_count: 0, verified: false, avatar_url: '' }
      : { id: user.id, email: user.email, full_name: 'Asha K', phone_number: '+919876543210', blood_group: 'O+', date_of_birth: '1990-05-01', country: 'India', state: 'Tamil Nadu', city: 'Chennai', availability: 'Available', donation_count: 0, verified: false, avatar_url: '' },
    donors: [
      { user_id: 'd1', display_name: 'Donor 7f3a', blood_group: 'O-', city: 'Chennai', availability: 'Available', donation_count: 2, verified: true },
      { user_id: 'd2', display_name: 'Donor 21bc', blood_group: 'A+', city: 'Madurai', availability: 'Available', donation_count: 0, verified: false },
    ],
    // Person-to-person requests, messages and the other people's contacts.
    donationRequests: incomingRequest ? [{
      id: 'dr-in-1', requester_id: 'u-ravi', donor_id: user.id, requester_name: 'Ravi', donor_name: 'Donor 00000000',
      blood_group: 'O+', units: 1, hospital_name: 'Govt Blood Bank', city: 'Chennai',
      needed_by: new Date(Date.now() + 86400000).toISOString(), safe_message: 'For my father, surgery tomorrow',
      status: 'PENDING', created_at: new Date().toISOString(), updated_at: new Date().toISOString(), responded_at: null,
    }] : [],
    messages: [],
    contacts: {
      d1: { user_id: 'd1', full_name: 'Kumar Selvam', phone_number: '+919800000001', email: 'kumar@example.com', city: 'Chennai', address: null },
      'u-ravi': { user_id: 'u-ravi', full_name: 'Ravi Shankar', phone_number: '+919800000002', email: 'ravi@example.com', city: 'Chennai', address: '4 Lake Road' },
    },
    notifications: incomingRequest ? [{
      id: 'n-in-1', title: 'Ravi needs O+ blood', body: '1 unit(s) at Govt Blood Bank, Chennai. Open to accept or decline.',
      kind: 'REQUEST', actor_id: 'u-ravi', donation_request_id: 'dr-in-1', severity: 'HIGH', status: 'unread', created_at: new Date().toISOString(),
    }] : [],
    calls: [],
    deleted: false,
    session() {
      return { access_token: accessToken(this.user, this.aal), token_type: 'bearer', expires_in: 3600, expires_at: now() + 3600, refresh_token: 'e2e-refresh', user: this.user }
    },
  }
}

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

/** Routes every request for the fake project to `backend`. */
export async function useFakeSupabase(page, backend) {
  // The app's own serverless endpoints (the assistant and its optional SMS
  // alert) are not part of the preview server, so answer them here instead of
  // letting them 404. Each call is recorded like the Supabase ones.
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    backend.calls.push({ method: request.method(), path: url.pathname, search: url.search, body: request.postDataJSON?.() ?? null })
    if (url.pathname === '/api/chatbot') return json(route, { answer: 'Offline guide', suggestions: [], offline: true })
    if (url.pathname === '/api/emergency-notify') return json(route, { ok: true, sms: { sent: false } })
    return json(route, { error: 'Not found' }, 404)
  })

  // Realtime: accept the socket and answer joins, so the app reports "live".
  await page.routeWebSocket(/e2e-test\.supabase\.co\/realtime/, (ws) => {
    ws.onMessage((message) => {
      const [joinRef, ref, topic, event, payload] = JSON.parse(String(message))
      if (event === 'phx_join') {
        // Echo the requested bindings with ids, as the real server does, so the
        // client reports the channel as live (no "updates unavailable" banner).
        const bindings = (payload?.config?.postgres_changes || []).map((binding, index) => ({ ...binding, id: index + 1 }))
        ws.send(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: { postgres_changes: bindings } }]))
      } else if (event === 'heartbeat' || event === 'access_token') {
        ws.send(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} }]))
      }
    })
  })

  await page.route(`${FAKE_URL}/**`, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    const path = url.pathname
    const body = request.postDataJSON?.() ?? null
    backend.calls.push({ method, path, search: url.search, body })

    // Auth
    if (path === '/auth/v1/settings') return json(route, { external: { google: false, email: true } })
    if (path === '/auth/v1/token') {
      if (url.searchParams.get('grant_type') === 'password') {
        if (body?.email !== backend.user.email || body?.password !== PASSWORD) return json(route, { code: 'invalid_credentials', msg: 'Invalid login credentials', error_code: 'invalid_credentials' }, 400)
        backend.aal = 'aal1'
        return json(route, backend.session())
      }
      return json(route, backend.session())
    }
    if (path === '/auth/v1/user') return json(route, backend.user)
    if (path === '/auth/v1/logout') return route.fulfill({ status: 204 })
    if (path === '/auth/v1/signup') return json(route, { ...backend.user, id: '00000000-0000-4000-8000-000000000002', email: body?.email, email_confirmed_at: null, identities: [{ id: 'i' }] })
    if (path === '/auth/v1/recover') return json(route, {})
    const factor = path.match(/^\/auth\/v1\/factors\/([^/]+)\/(challenge|verify)$/)
    if (factor?.[2] === 'challenge') return json(route, { id: 'challenge-1', type: 'totp', expires_at: now() + 300 })
    if (factor?.[2] === 'verify') {
      if (body?.code !== TOTP_CODE) return json(route, { code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered', error_code: 'mfa_verification_failed' }, 422)
      backend.aal = 'aal2'
      return json(route, backend.session())
    }

    // Database (PostgREST)
    const table = path.replace('/rest/v1/', '')
    // Like the real database: phone and address are stored encrypted, so the
    // profiles table never returns them; get_my_contact_details() does.
    const withoutContact = (profile) => Object.fromEntries(Object.entries(profile).filter(([key]) => key !== 'phone_number' && key !== 'address_line1'))
    if (method === 'GET') {
      if (table === 'profiles') return json(route, [withoutContact(backend.profile)])
      if (table === 'donor_directory') return json(route, backend.donors)
      if (table === 'notifications') return json(route, backend.notifications)
      if (table === 'donation_requests') return json(route, backend.donationRequests)
      if (table === 'donation_messages') return json(route, backend.messages)
      if (table === 'user_blocks') return json(route, [])
      return json(route, [])
    }
    const other = (request) => (request.requester_id === backend.user.id ? request.donor_id : request.requester_id)
    const findRequest = () => backend.donationRequests.find((r) => r.id === body?.p_request_id)
    if (table === 'rpc/send_donation_request') {
      const donor = backend.donors.find((d) => d.user_id === body.p_donor_id)
      const row = {
        id: `dr-${backend.donationRequests.length + 1}`, requester_id: backend.user.id, donor_id: body.p_donor_id,
        requester_name: 'Asha', donor_name: donor?.display_name || 'Donor', blood_group: body.p_blood_group, units: body.p_units,
        hospital_name: body.p_hospital_name, city: body.p_city, needed_by: body.p_needed_by, safe_message: body.p_message,
        status: 'PENDING', created_at: new Date().toISOString(), updated_at: new Date().toISOString(), responded_at: null,
      }
      backend.donationRequests.unshift(row)
      return json(route, row)
    }
    if (table === 'rpc/respond_to_donation_request') {
      const request = findRequest()
      request.status = body.p_accept ? 'ACCEPTED' : 'DECLINED'
      request.responded_at = new Date().toISOString()
      return json(route, request)
    }
    if (table === 'rpc/cancel_donation_request') {
      const request = findRequest()
      request.status = 'CANCELLED'
      return json(route, request)
    }
    if (table === 'rpc/get_my_contact_details') {
      return json(route, [{ phone_number: backend.profile.phone_number || null, address_line1: backend.profile.address_line1 || null }])
    }
    if (table === 'rpc/get_donation_contacts') {
      const request = findRequest()
      if (request?.status !== 'ACCEPTED') return json(route, { code: 'P0001', message: 'Contact details are shared only after the donor accepts' }, 400)
      return json(route, [backend.contacts[other(request)]])
    }
    if (table === 'rpc/send_donation_message') {
      const message = { id: `m-${backend.messages.length + 1}`, request_id: body.p_request_id, sender_id: backend.user.id, body: body.p_body, created_at: new Date().toISOString() }
      backend.messages.push(message)
      return json(route, message)
    }
    if (table === 'rpc/set_user_block' || table === 'rpc/report_user') return route.fulfill({ status: 204 })
    if (table === 'rpc/export_my_data') return json(route, { format: 'b-connect-export-v1', profile: backend.profile, donation_requests: backend.donationRequests })
    if (table === 'rpc/delete_my_account') {
      backend.deleted = true
      return route.fulfill({ status: 204 })
    }
    // Like PostgREST: a profile update answers with the saved row.
    if (method === 'PATCH' && table === 'profiles') {
      Object.assign(backend.profile, body)
      return json(route, withoutContact(backend.profile))
    }
    if (method === 'PATCH') return route.fulfill({ status: 204 })
    return json(route, {})
  })
}

/** Signs in through the real log-in form. */
export async function logIn(page, { email = 'asha@example.com', password = PASSWORD } = {}) {
  await page.goto('/login')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
}
