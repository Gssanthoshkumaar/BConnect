import process from 'node:process'
import { handleEmergencyNotify } from '../server/emergencyNotify.js'

// All checks (session, input, recent request, per-account limit) live in
// server/emergencyNotify.js, shared with the local dev server.
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const result = await handleEmergencyNotify({ authorization: req.headers.authorization, body: req.body }, process.env)
  for (const [name, value] of Object.entries(result.headers)) res.setHeader(name, value)
  return res.status(result.status).json(result.body)
}
