import process from 'node:process'
import { checkRateLimit, generateChatReply, validateChatPayload } from '../server/chatbotService.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const clientIp = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown'
  const limit = checkRateLimit(clientIp)
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec))
    return res.status(429).json({
      error: `Too many requests. Please wait ${limit.retryAfterSec} seconds.`,
    })
  }

  const validation = validateChatPayload(req.body)
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error })
  }

  const result = await generateChatReply(validation, process.env)
  return res.status(result.status).json(result.body)
}
