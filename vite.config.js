/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { deploymentProblems } from './config/deployCheck.mjs'
import { checkRateLimit, generateChatReply, sendTwilioAlert, validateChatPayload } from './server/chatbotService.js'

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > 64_000) reject(new Error('Payload too large'))
    })
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}) } catch (e) { reject(e) }
    })
    req.on('error', reject)
  })
}

// Serves /api/chatbot and /api/emergency-notify during local `vite` dev
// without exposing GEMINI_API_KEY or Twilio secrets to the browser bundle.
function localApiMiddleware(env) {
  return {
    name: 'bconnect-local-api',
    configureServer(server) {
      server.middlewares.use('/api/chatbot', async (req, res, next) => {
        if (req.method !== 'POST') return next()
        res.setHeader('Content-Type', 'application/json')
        const ip = req.socket?.remoteAddress || 'local'
        const limit = checkRateLimit(ip)
        if (!limit.allowed) {
          res.statusCode = 429
          res.setHeader('Retry-After', String(limit.retryAfterSec))
          res.end(JSON.stringify({ error: `Too many requests. Please wait ${limit.retryAfterSec} seconds.` }))
          return
        }
        try {
          const body = await readJsonBody(req)
          const validation = validateChatPayload(body)
          if (!validation.valid) {
            res.statusCode = 400
            res.end(JSON.stringify({ error: validation.error }))
            return
          }
          const result = await generateChatReply(validation, env)
          res.statusCode = result.status
          res.end(JSON.stringify(result.body))
        } catch {
          res.statusCode = 400
          res.end(JSON.stringify({ error: 'Invalid JSON request.' }))
        }
      })

      server.middlewares.use('/api/emergency-notify', async (req, res, next) => {
        if (req.method !== 'POST') return next()
        res.setHeader('Content-Type', 'application/json')
        try {
          const body = await readJsonBody(req)
          const coordinatorPhone = env.TWILIO_COORDINATOR_PHONE || ''
          const sms = coordinatorPhone
            ? await sendTwilioAlert({
                to: coordinatorPhone,
                message: `B Connect Emergency: ${body?.units || 1} unit(s) of ${body?.bloodGroup || ''} needed at ${body?.hospitalName || ''}, ${body?.city || ''}.`,
              }, env)
            : { sent: false, reason: 'no_coordinator_phone' }
          res.statusCode = 200
          res.end(JSON.stringify({ ok: true, sms }))
        } catch {
          res.statusCode = 400
          res.end(JSON.stringify({ error: 'Invalid JSON request.' }))
        }
      })
    },
  }
}

// Opens the connection to Supabase while the page is still loading, so the
// first session and data requests start without a DNS/TLS round trip.
function supabasePreconnect(supabaseUrl) {
  return {
    name: 'bconnect-supabase-preconnect',
    transformIndexHtml() {
      if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(supabaseUrl || '')) return []
      const origin = new URL(supabaseUrl).origin
      return [
        { tag: 'link', attrs: { rel: 'preconnect', href: origin, crossorigin: '' }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'dns-prefetch', href: origin }, injectTo: 'head' },
      ]
    },
  }
}

export default defineConfig(({ command, mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }

  // On Vercel, refuse to build a site that would silently save nothing or
  // have every Supabase request blocked by the Content-Security-Policy.
  if (command === 'build' && process.env.VERCEL) {
    const vercelConfig = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'))
    const problems = deploymentProblems(env, vercelConfig)
    if (problems.length) {
      throw new Error(`\n\nB Connect cannot be deployed yet:\n- ${problems.join('\n- ')}\n`)
    }
  }

  return {
    plugins: [react(), supabasePreconnect(env.VITE_SUPABASE_URL), localApiMiddleware(env)],
    // Vitest runs src/ only; e2e/ holds Playwright tests (npm run test:e2e).
    // Long form flows (4-step sign-up) can pass 5 s on a busy machine.
    test: { exclude: ['e2e/**', 'node_modules/**', 'dist/**', 'dist-e2e/**'], testTimeout: 15000 },
    build: {
      target: 'es2020',
      // Source maps would publish the original source; not needed in production.
      sourcemap: false,
      rollupOptions: {
        output: {
          // Separate long-lived vendor chunks so app updates do not invalidate
          // the cached React and Supabase code for returning visitors.
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined
            if (id.includes('@supabase')) return 'vendor-supabase'
            if (id.includes('react-router')) return 'vendor-router'
            if (id.includes('react-dom') || id.includes('/react/') || id.includes('scheduler')) return 'vendor-react'
            return undefined
          },
        },
      },
    },
  }
})
