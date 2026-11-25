// When Google sign-in or an email link fails, Supabase sends the browser back
// with ?error=…&error_description=… (or the same in the #hash) and no session.
// Without this the visitor silently lands on a page as if nothing happened.
// Read the error once at start-up, take it out of the address bar, and send
// the visitor to the login page where the message is shown.

export const SIGN_IN_FAILED = 'Sign-in did not finish. Please try again, or log in with your email and password.'
export const LINK_EXPIRED = 'That email link has expired or was already used. Log in, or ask for a new link.'

let pending = null

export function readAuthReturnError(loc) {
  const hash = new URLSearchParams((loc.hash || '').replace(/^#/, ''))
  const query = new URLSearchParams(loc.search || '')
  const get = (key) => hash.get(key) || query.get(key)
  const error = get('error')
  // Only Supabase's auth answers carry these; an unrelated ?error= is left alone.
  if (!error || !(get('error_description') || get('error_code'))) return null
  return get('error_code') === 'otp_expired' ? LINK_EXPIRED : SIGN_IN_FAILED
}

export function captureAuthReturnError(win = typeof window === 'undefined' ? null : window) {
  if (!win) return
  const message = readAuthReturnError(win.location)
  if (!message) return
  pending = message
  win.history.replaceState(win.history.state, '', '/login')
}

// The login page shows the message once.
export function takeAuthReturnError() {
  const message = pending
  pending = null
  return message
}
