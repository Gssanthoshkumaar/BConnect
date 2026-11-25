// Where to send someone after signing in or finishing their profile. Only a
// path on this site is allowed: never "//host", "/\host" (browsers read both
// as another website) or a full URL.
const BACKSLASH = String.fromCharCode(92)

export function safeRedirect(target, fallback = '/dashboard') {
  return typeof target === 'string'
    && target.startsWith('/')
    && !target.startsWith('//')
    && !target.startsWith(`/${BACKSLASH}`)
    ? target
    : fallback
}
