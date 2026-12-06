import process from 'node:process'
import { handleChat } from '../server/chatbotService.js'

// All checks (per-IP limit, Supabase session, input, per-account limits,
// cache, Gemini) live in server/chatbotService.js, shared with the dev server.
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  // Vercel sets x-real-ip / x-forwarded-for to the client address itself.
  const ip = req.headers['x-real-ip'] || req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown'
  let body
  try {
    body = req.body // Vercel's parser throws on malformed JSON
  } catch {
    return res.status(400).json({ error: 'Invalid JSON request.' })
  }
  const result = await handleChat({ authorization: req.headers.authorization, body, ip }, process.env)
  for (const [name, value] of Object.entries(result.headers)) res.setHeader(name, value)
  return res.status(result.status).json(result.body)
}
