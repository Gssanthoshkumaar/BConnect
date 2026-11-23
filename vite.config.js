/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { deploymentProblems } from './config/deployCheck.mjs'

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
    plugins: [react(), supabasePreconnect(env.VITE_SUPABASE_URL)],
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
