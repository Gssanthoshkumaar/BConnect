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

export function createBackend({ withTwoStep = false } = {}) {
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
    profile: { id: user.id, email: user.email, full_name: 'Asha K', phone_number: '+919876543210', blood_group: 'O+', date_of_birth: '1990-05-01', country: 'India', state: 'Tamil Nadu', city: 'Chennai', availability: 'Available', donation_count: 0, verified: false, avatar_url: '' },
    donors: [
      { user_id: 'd1', display_name: 'Donor 7f3a', blood_group: 'O-', city: 'Chennai', availability: 'Available', donation_count: 2, verified: true },
      { user_id: 'd2', display_name: 'Donor 21bc', blood_group: 'A+', city: 'Madurai', availability: 'Available', donation_count: 0, verified: false },
    ],
    partners: [{ id: 'org-1', display_name: 'Verified Test Hospital', city: 'Chennai' }],
    requests: [],
    notifications: [],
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
  // Realtime: accept the socket and answer joins, so the app reports "live".
  await page.routeWebSocket(/e2e-test\.supabase\.co\/realtime/, (ws) => {
    ws.onMessage((message) => {
      const [joinRef, ref, topic, event] = JSON.parse(String(message))
      if (event === 'phx_join' || event === 'heartbeat' || event === 'access_token') {
        ws.send(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: { postgres_changes: [] } }]))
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
    if (method === 'GET') {
      if (table === 'profiles') return json(route, [backend.profile])
      if (table === 'donor_directory') return json(route, backend.donors)
      if (table === 'blood_requests') return json(route, backend.requests)
      if (table === 'notifications') return json(route, backend.notifications)
      if (table === 'pilot_organizations') return json(route, backend.partners)
      if (table === 'coordinator_memberships') return json(route, [])
      return json(route, [])
    }
    if (table === 'rpc/create_pilot_request') {
      const row = {
        id: `req-${backend.requests.length + 1}`, requester_id: backend.user.id, partner_organization_id: body.p_partner_organization_id,
        patient_name: body.p_patient_name, blood_group: body.p_blood_group, units: body.p_units, hospital_name: body.p_hospital_name,
        city: body.p_city, emergency_level: body.p_emergency_level, status: 'DRAFT', required_by: body.p_required_by,
        created_at: new Date().toISOString(), updated_at: new Date().toISOString(), consent_id: 'consent-1',
      }
      backend.requests.unshift(row)
      return json(route, [row])
    }
    if (table === 'rpc/export_my_data') return json(route, { format: 'b-connect-export-v1', profile: backend.profile, blood_requests: backend.requests })
    if (table === 'rpc/delete_my_account') {
      backend.deleted = true
      return route.fulfill({ status: 204 })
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
