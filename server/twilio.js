import { Buffer } from 'node:buffer'
import process from 'node:process'

/**
 * Optional server-side Twilio SMS sender. Sends only when TWILIO_ACCOUNT_SID,
 * TWILIO_AUTH_TOKEN and TWILIO_PHONE_NUMBER are set on the server; the
 * credentials never reach the browser. Never throws: a slow or failing Twilio
 * must not turn into an unhandled error in the endpoint.
 */

const TWILIO_TIMEOUT_MS = 10_000

export async function sendTwilioAlert({ to, message }, env = process.env, fetchImpl = fetch) {
  const sid = env.TWILIO_ACCOUNT_SID
  const token = env.TWILIO_AUTH_TOKEN
  const from = env.TWILIO_PHONE_NUMBER
  if (!sid || !token || !from || !to || !message) {
    return { sent: false, reason: 'twilio_not_configured' }
  }

  const auth = Buffer.from(`${sid}:${token}`).toString('base64')
  const params = new URLSearchParams({
    To: String(to).trim(),
    From: String(from).trim(),
    Body: String(message).slice(0, 320),
  })

  try {
    const res = await fetchImpl(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
      signal: AbortSignal.timeout(TWILIO_TIMEOUT_MS),
    })
    if (!res.ok) return { sent: false, reason: `twilio_http_${res.status}` }
    const data = await res.json().catch(() => ({}))
    return { sent: true, sid: data.sid }
  } catch {
    return { sent: false, reason: 'twilio_unreachable' }
  }
}
