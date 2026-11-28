import process from 'node:process'
import { checkRateLimit, sendTwilioAlert } from '../server/chatbotService.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const clientIp = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown'
  const limit = checkRateLimit(`sms:${clientIp}`)
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec))
    return res.status(429).json({ error: `Rate limit exceeded. Retry in ${limit.retryAfterSec}s.` })
  }

  const authHeader = req.headers.authorization || ''
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' })
  }

  const { bloodGroup, city, hospitalName, units } = req.body || {}
  if (!bloodGroup || !city || !hospitalName) {
    return res.status(400).json({ error: 'Missing required emergency notification fields.' })
  }

  // Optional Twilio alert to configured coordinator/on-call number if enabled on server
  const coordinatorPhone = process.env.TWILIO_COORDINATOR_PHONE || ''
  const smsResult = coordinatorPhone
    ? await sendTwilioAlert({
        to: coordinatorPhone,
        message: `B Connect Emergency: ${units || 1} unit(s) of ${bloodGroup} needed at ${hospitalName}, ${city}.`,
      })
    : { sent: false, reason: 'no_coordinator_phone' }

  return res.status(200).json({ ok: true, sms: smsResult })
}
