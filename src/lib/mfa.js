import { supabase } from './supabaseClient.js'

// Two-step verification with an authenticator app (TOTP). Supabase keeps the
// factors; a session that has entered a code is "aal2". Once an account has an
// authenticator app, the database gives a session below aal2 none of its data.

export const CODE_PATTERN = /^\d{6}$/

/** Removes spaces and dashes people type or paste ("123 456"). */
export const cleanCode = (value) => String(value || '').replace(/[\s-]/g, '')

export async function listAuthenticators(client = supabase) {
  const { data, error } = await client.auth.mfa.listFactors()
  if (error) throw error
  const all = data?.all || []
  return {
    verified: all.filter((factor) => factor.factor_type === 'totp' && factor.status === 'verified'),
    unverified: all.filter((factor) => factor.factor_type === 'totp' && factor.status !== 'verified'),
  }
}

/** Checks a 6-digit code; on success the session becomes aal2. */
export async function verifyCode(factorId, code, client = supabase) {
  const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code: cleanCode(code) })
  if (error) throw error
}

/**
 * Starts setting up an authenticator app. A half-finished earlier attempt is
 * removed first, or Supabase refuses a second factor with the same name.
 * Returns the QR code (an SVG data URL) and the secret for manual entry.
 */
export async function startEnrolment(client = supabase) {
  const { unverified } = await listAuthenticators(client)
  for (const factor of unverified) {
    const { error } = await client.auth.mfa.unenroll({ factorId: factor.id })
    if (error) throw error
  }
  const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Authenticator app' })
  if (error) throw error
  return { factorId: data.id, qrCode: data.totp?.qr_code || '', secret: data.totp?.secret || '' }
}

export async function removeAuthenticator(factorId, client = supabase) {
  const { error } = await client.auth.mfa.unenroll({ factorId })
  if (error) throw error
}

/** Wording for the mistakes people actually make with codes. */
export function codeErrorMessage(error) {
  const message = String(error?.message || '').toLowerCase()
  if (/invalid|incorrect|expired|totp/.test(message)) return 'That code did not work. Enter the newest 6-digit code from your app; if it keeps failing, check that the time on your phone is set automatically.'
  if (/rate limit|too many/.test(message) || error?.status === 429) return 'Too many attempts. Wait a minute and try again.'
  if (/failed to fetch|network/.test(message)) return 'You appear to be offline. Check your connection and try again.'
  return 'The code could not be checked. Try again.'
}
