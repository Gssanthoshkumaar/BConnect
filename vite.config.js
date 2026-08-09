import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import twilio from 'twilio'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [
      react(),
      {
        name: 'twilio-sms-api',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            if (req.url === '/api/send-sms' && req.method === 'POST') {
              let body = ''
              req.on('data', chunk => {
                body += chunk.toString()
              })
              req.on('end', async () => {
                try {
                  const { to, message } = JSON.parse(body)

                  const accountSid = env.TWILIO_ACCOUNT_SID
                  const authToken = env.TWILIO_AUTH_TOKEN
                  const fromNumber = env.TWILIO_PHONE_NUMBER

                  if (!accountSid || !authToken || !fromNumber) {
                    res.statusCode = 400
                    res.setHeader('Content-Type', 'application/json')
                    res.end(JSON.stringify({ error: 'Twilio keys are not configured in your .env file yet.' }))
                    return
                  }

                  const client = twilio(accountSid, authToken)
                  
                  let formattedTo = to.trim()
                  if (!formattedTo.startsWith('+')) {
                    if (formattedTo.length === 10) {
                      formattedTo = '+91' + formattedTo
                    } else if (formattedTo.startsWith('91') && formattedTo.length === 12) {
                      formattedTo = '+' + formattedTo
                    }
                  }

                  const response = await client.messages.create({
                    body: message,
                    from: fromNumber,
                    to: formattedTo
                  })

                  res.setHeader('Content-Type', 'application/json')
                  res.end(JSON.stringify({ success: true, sid: response.sid }))
                } catch (err) {
                  res.statusCode = 500
                  res.setHeader('Content-Type', 'application/json')
                  res.end(JSON.stringify({ error: err.message }))
                }
              })
            } else {
              next()
            }
          })
        }
      }
    ],
  }
})
