// Cloudflare Turnstile bot check for sign-up, log-in and password reset.
// Off unless VITE_TURNSTILE_SITE_KEY is set. Supabase verifies the token once
// the owner adds the matching secret key under Auth → Bot and Abuse Protection.
export const captchaSiteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim()
export const captchaEnabled = Boolean(captchaSiteKey)

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let loading = null

/** Loads the Turnstile script once; resolves with window.turnstile. */
export function loadTurnstile() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No browser'))
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = SCRIPT_URL
      script.async = true
      script.defer = true
      script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not start')))
      script.onerror = () => {
        loading = null
        reject(new Error('Turnstile could not be loaded'))
      }
      document.head.appendChild(script)
    })
  }
  return loading
}

/** Adds the token to Supabase auth options only when the check is on. */
export const withCaptcha = (options, token) => (captchaEnabled ? { ...options, captchaToken: token } : options)

export const CAPTCHA_MISSING = 'Complete the security check, then try again.'
