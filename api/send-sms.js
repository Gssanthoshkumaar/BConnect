const twilio = require('twilio');

module.exports = async function handler(req, res) {
  // Set CORS headers so it can be called from the frontend
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const { to, message } = req.body;

    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const fromNumber = process.env.TWILIO_PHONE_NUMBER;

    if (!accountSid || !authToken || !fromNumber) {
      return res.status(400).json({ error: 'Twilio keys are not configured in Vercel environment variables.' });
    }

    const client = twilio(accountSid, authToken);

    let formattedTo = to.trim();
    if (!formattedTo.startsWith('+')) {
      if (formattedTo.length === 10) {
        formattedTo = '+91' + formattedTo;
      } else if (formattedTo.startsWith('91') && formattedTo.length === 12) {
        formattedTo = '+' + formattedTo;
      }
    }

    const response = await client.messages.create({
      body: message,
      from: fromNumber,
      to: formattedTo
    });

    return res.status(200).json({ success: true, sid: response.sid });
  } catch (err) {
    console.error('Twilio serverless function error:', err);
    return res.status(500).json({ error: err.message });
  }
};
