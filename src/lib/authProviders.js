// Asks the Supabase project which sign-in providers are switched on, so the
// Google button can explain itself instead of failing when Google is off.
// The /auth/v1/settings endpoint is public (anon key) and returns no secrets.
// One cached answer per Supabase project URL.
const cache = new Map()

export function isGoogleSignInEnabled({
  url = import.meta.env.VITE_SUPABASE_URL,
  anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY,
  fetchImpl = typeof fetch === 'undefined' ? null : fetch,
} = {}) {
  if (!url || !anonKey || !fetchImpl) return Promise.resolve(false)
  if (!cache.has(url)) {
    cache.set(url, fetchImpl(`${url}/auth/v1/settings`, { headers: { apikey: anonKey } })
      .then((response) => (response.ok ? response.json() : null))
      .then((settings) => Boolean(settings?.external?.google))
      .catch(() => false)
      .then((enabled) => {
        // Do not cache a failure: a later tap can try again.
        if (!enabled) cache.delete(url)
        return enabled
      }))
  }
  return cache.get(url)
}
