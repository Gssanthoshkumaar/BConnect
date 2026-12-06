// Deployment checks shared by the Vite build (on Vercel) and `npm run check`.
//
// Two mistakes would ship a broken site without any error:
//   1. Missing Supabase variables: the app silently runs in "preview mode"
//      and saves nothing.
//   2. A Supabase URL that differs from the host allowed by the
//      Content-Security-Policy in vercel.json: the browser blocks every API
//      and Realtime request.
// These functions turn both into clear build errors.

export const REQUIRED_ENV = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']

/** The Supabase hosts the CSP allows (https and wss). */
export function cspSupabaseHosts(vercelConfig) {
  const csp = (vercelConfig.headers || [])
    .flatMap((rule) => rule.headers || [])
    .find((header) => header.key.toLowerCase() === 'content-security-policy')?.value || ''
  const connect = csp.split(';').map((part) => part.trim()).find((part) => part.startsWith('connect-src')) || ''
  const hosts = (scheme) => connect.split(/\s+/).filter((source) => source.startsWith(`${scheme}://`) && source.endsWith('.supabase.co')).map((source) => source.slice(scheme.length + 3))
  return { https: hosts('https'), wss: hosts('wss') }
}

// Vite copies every VITE_* variable the app reads into the public bundle, so a
// server secret must never carry that prefix (GEMINI_API_KEY, TWILIO_*, ...).
const SECRET_NAME = /GEMINI|TWILIO|SERVICE_ROLE|SECRET/i

/** Names (never values) of VITE_* variables that look like server secrets. */
export function exposedSecretNames(env) {
  return Object.keys(env || {}).filter((name) => /^VITE_/i.test(name) && SECRET_NAME.test(name)).sort()
}

/** Problems with the build environment; an empty list means ready to deploy. */
export function deploymentProblems(env, vercelConfig) {
  const problems = []
  const exposed = exposedSecretNames(env)
  if (exposed.length) {
    problems.push(`These variables would be published in the browser bundle: ${exposed.join(', ')}. Rename them without the VITE_ prefix (e.g. GEMINI_API_KEY) so they stay on the server, then redeploy.`)
  }
  const missing = REQUIRED_ENV.filter((name) => !env[name] || /your-|placeholder/i.test(env[name]))
  if (missing.length) {
    problems.push(`Missing environment variables: ${missing.join(', ')}. Add them in Vercel → Project → Settings → Environment Variables (Production and Preview), then redeploy.`)
  }
  if (env.VITE_SUPABASE_URL) {
    let host = ''
    try {
      host = new URL(env.VITE_SUPABASE_URL).host
    } catch {
      problems.push('VITE_SUPABASE_URL is not a valid URL (expected https://<project-ref>.supabase.co).')
    }
    const allowed = cspSupabaseHosts(vercelConfig)
    if (host && (!allowed.https.includes(host) || !allowed.wss.includes(host))) {
      problems.push(`VITE_SUPABASE_URL points to ${host}, but the Content-Security-Policy in vercel.json allows ${allowed.https.join(', ') || 'no Supabase host'}. Update both connect-src entries (https:// and wss://) in vercel.json, or every request will be blocked.`)
    }
  }
  return problems
}
