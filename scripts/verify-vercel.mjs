// Checks vercel.json before a deployment: build settings, SPA routing, caching,
// security headers and that the CSP allows the Supabase project the app uses.
// Run with `npm run verify:vercel` (part of `npm run check`).
import { readFileSync, existsSync } from 'node:fs'
import { loadEnv } from 'vite'
import { cspSupabaseHosts, deploymentProblems, exposedSecretNames } from '../config/deployCheck.mjs'

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
let failures = 0
const check = (name, ok, detail = '') => {
  if (ok) console.log(`PASS ${name}`)
  else { failures += 1; console.log(`FAIL ${name}${detail ? `: ${detail}` : ''}`) }
}

// Build settings
check('framework is vite', config.framework === 'vite')
check('install with npm ci (lockfile)', config.installCommand === 'npm ci')
check('build command', config.buildCommand === 'npm run build')
check('output directory is dist', config.outputDirectory === 'dist')

// Routing: every app route serves index.html, but missing build files 404
// instead of returning HTML (which would break returning visitors after a deploy).
const rewrite = (config.rewrites || []).find((r) => r.destination === '/index.html')
const spa = rewrite ? new RegExp(`^${rewrite.source.replace(/\//g, '\\/')}$`) : null
check('SPA rewrite exists', Boolean(spa))
if (spa) {
  for (const path of ['/', '/dashboard', '/request/abc', '/donor/1', '/find-blood']) check(`rewrite serves the app for ${path}`, spa.test(path))
  check('rewrite skips /assets/* (missing chunks 404)', !spa.test('/assets/index-abc123.js'))
  // Serverless functions must never be answered with the app's HTML.
  for (const path of ['/api/chatbot', '/api/emergency-notify']) check(`rewrite skips ${path}`, !spa.test(path))
}

// Serverless functions: a short time limit, so a slow upstream cannot run up cost.
const fnLimits = Object.entries(config.functions || {})
check('api functions have a maxDuration of at most 30 s', fnLimits.length > 0 && fnLimits.every(([, fn]) => Number.isFinite(fn.maxDuration) && fn.maxDuration <= 30))

// Caching
const headersFor = (source) => (config.headers || []).find((rule) => rule.source === source)?.headers || []
const assetCache = headersFor('/assets/(.*)').find((h) => h.key === 'Cache-Control')?.value || ''
check('hashed assets cached for a year, immutable', assetCache.includes('max-age=31536000') && assetCache.includes('immutable'))

// Security headers on every response
const global = Object.fromEntries(headersFor('/(.*)').map((h) => [h.key.toLowerCase(), h.value]))
for (const key of ['content-security-policy', 'strict-transport-security', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'permissions-policy']) {
  check(`header ${key}`, Boolean(global[key]))
}
const csp = global['content-security-policy'] || ''
// The only outside script and frame allowed is Cloudflare Turnstile (bot check).
check("CSP: scripts only from 'self' and Turnstile", /script-src 'self' https:\/\/challenges\.cloudflare\.com(;|$)/.test(csp))
check('CSP: frames only from Turnstile', /frame-src https:\/\/challenges\.cloudflare\.com(;|$)/.test(csp))
check("CSP: no inline or eval scripts", !/script-src[^;]*'unsafe-(inline|eval)'/.test(csp))
check("CSP: no framing (frame-ancestors 'none')", csp.includes("frame-ancestors 'none'"))
const hosts = cspSupabaseHosts(config)
check('CSP allows one Supabase host over https and wss', hosts.https.length === 1 && hosts.wss.length === 1 && hosts.https[0] === hosts.wss[0], JSON.stringify(hosts))

// Local .env (if present) must match the CSP host, exactly as the Vercel build checks.
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
if (existsSync(new URL('../.env', import.meta.url))) {
  const problems = deploymentProblems(loadEnv('production', root, ''), config)
  check('.env passes the Vercel build checks (Supabase host, no exposed secrets)', problems.length === 0, problems.join(' '))
} else {
  console.log('SKIP .env check (no .env file; Vercel checks its own variables at build time)')
}

// Server secrets must never use a VITE_ name (Vite publishes those in the
// bundle). Checks .env, .env.example and the shell; prints names, never values.
const envExample = new URL('../.env.example', import.meta.url)
const exampleNames = existsSync(envExample)
  ? Object.fromEntries([...readFileSync(envExample, 'utf8').matchAll(/^\s*([A-Za-z_]\w*)\s*=/gm)].map((m) => [m[1], '']))
  : {}
const exposed = exposedSecretNames({ ...exampleNames, ...loadEnv('production', root, ''), ...process.env })
check('no server secret has a VITE_ name (GEMINI, TWILIO, SERVICE_ROLE, SECRET)', exposed.length === 0, exposed.join(', '))

console.log(failures ? `\n${failures} FAILED` : '\nVERCEL CONFIG OK')
process.exit(failures ? 1 : 0)
