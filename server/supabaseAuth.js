import process from 'node:process'

/**
 * Server-side Supabase session check shared by the /api endpoints.
 *
 * The caller's access token is checked with Supabase itself (GET
 * /auth/v1/user with the public anon key and the caller's own token), so a
 * forged or expired token never passes. Only the anon key is used: the server
 * has no service-role key and needs none.
 */

const AUTH_TIMEOUT_MS = 5000

/** The Supabase project the server talks to, or null when not configured. */
export function supabaseConfig(env = process.env) {
  const url = String(env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
  const anonKey = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || ''
  return /^https:\/\//.test(url) && anonKey ? { url, anonKey } : null
}

/** The token from an `Authorization: Bearer <token>` header, or ''. */
export function bearerToken(authorization) {
  return /^Bearer\s+(\S+)$/i.exec(String(authorization || '').trim())?.[1] || ''
}

/**
 * The signed-in Supabase user for this Authorization header, or null.
 *
 * Returns null for a missing, malformed, expired or rejected token, and when
 * Supabase is not configured. Throws only when Supabase could not be reached
 * (network error or timeout), so callers can answer 503 instead of 401.
 */
export async function getSupabaseUser(authorization, env = process.env, fetchImpl = fetch) {
  const token = bearerToken(authorization)
  const config = supabaseConfig(env)
  if (!token || !config) return null
  const res = await fetchImpl(`${config.url}/auth/v1/user`, {
    headers: { apikey: config.anonKey, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
  })
  if (!res.ok) return null
  const user = await res.json().catch(() => null)
  return user && typeof user.id === 'string' && user.id ? user : null
}

/**
 * Calls a Supabase RPC as the signed-in user (anon key + the caller's own
 * token, so auth.uid() is the caller and RLS applies). Always POST: a GET RPC
 * runs read-only. Returns the parsed JSON result; throws when Supabase cannot
 * be reached or answers with an error, so callers fail closed.
 */
export async function callUserRpc(name, args, authorization, env = process.env, fetchImpl = fetch) {
  const token = bearerToken(authorization)
  const config = supabaseConfig(env)
  if (!token || !config) throw new Error('Supabase is not configured')
  const res = await fetchImpl(`${config.url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: config.anonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args || {}),
    signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`Supabase RPC ${name} failed with HTTP ${res.status}`)
  return res.json()
}
