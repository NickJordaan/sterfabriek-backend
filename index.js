import http from 'http';

// ====== CONFIG ======
const PORT = process.env.PORT || 3000;
const RESEND_API_KEY = process.env.RESEND_API_KEY || '';
const TO_EMAIL = process.env.TO_EMAIL || 'janelie@sterfabriek.co.za';
const FROM_EMAIL = process.env.FROM_EMAIL || 'onboarding@resend.dev';
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '*').split(',').map(s => s.trim());

// ====== RATE LIMITING ======
const ipRequests = new Map(); // ip -> [{ timestamp }]
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const RATE_LIMIT_MAX = 5; // max 5 requests per hour per IP

function isRateLimited(ip) {
  const now = Date.now();
  const requests = ipRequests.get(ip) || [];
  // Filter to only requests within the window
  const recent = requests.filter(t => now - t < RATE_LIMIT_WINDOW_MS);
  ipRequests.set(ip, recent);
  return recent.length >= RATE_LIMIT_MAX;
}

function recordRequest(ip) {
  const requests = ipRequests.get(ip) || [];
  requests.push(Date.now());
  ipRequests.set(ip, requests);
}

// ====== PHONE VALIDATION ======
function isValidPhone(phone) {
  if (!phone || typeof phone !== 'string') return false;
  const cleaned = phone.trim();
  if (cleaned.length < 7) return false;
  if (cleaned.length > 20) return false;
  // Must contain at least 7 digits
  const digitsOnly = cleaned.replace(/\D/g, '');
  return digitsOnly.length >= 7;
}

// ====== CORS ======
function getCorsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.includes('*') || ALLOWED_ORIGINS.includes(origin);
  return {
    'Access-Control-Allow-Origin': allowed ? origin : ALLOWED_ORIGINS[0] || '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json',
  };
}

// ====== EMAIL VIA RESEND ======
async function sendEmail(phone) {
  if (!RESEND_API_KEY) {
    throw new Error('RESEND_API_KEY not configured');
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: `Sterfabriek <${FROM_EMAIL}>`,
      to: [TO_EMAIL],
      subject: 'New Callback Request / Nuwe Terugbel Versoek',
      text: `A new person requested a callback from the landing page.\n\nPhone number:\n${phone}\n\nPage/source:\nLanding page callback section`,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Resend API error: ${error}`);
  }

  return await response.json();
}

// ====== SERVER ======
const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || '';
  const corsHeaders = getCorsHeaders(origin);

  // Handle preflight OPTIONS
  if (req.method === 'OPTIONS') {
    Object.entries(corsHeaders).forEach(([k, v]) => res.setHeader(k, v));
    res.writeHead(204);
    res.end();
    return;
  }

  // Health check
  if (req.method === 'GET' && req.url === '/health') {
    Object.entries(corsHeaders).forEach(([k, v]) => res.setHeader(k, v));
    res.writeHead(200);
    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  // Callback endpoint
  if (req.method === 'POST' && req.url === '/api/callback') {
    const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
    const ip = String(clientIp).split(',')[0].trim();

    Object.entries(corsHeaders).forEach(([k, v]) => res.setHeader(k, v));

    // Rate limiting
    if (isRateLimited(ip)) {
      res.writeHead(429);
      res.end(JSON.stringify({ error: 'Too many requests. Please try again later.' }));
      return;
    }

    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', async () => {
      try {
        const data = JSON.parse(body);
        const { phone, _honeypot } = data;

        // Honeypot check - bots fill this in, humans don't
        if (_honeypot) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Spam detected' }));
          return;
        }

        // Phone validation
        if (!isValidPhone(phone)) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Please enter a valid phone number.' }));
          return;
        }

        // Send email
        await sendEmail(phone.trim());
        recordRequest(ip);

        res.writeHead(200);
        res.end(JSON.stringify({ success: true, message: 'Callback request received.' }));
      } catch (err) {
        console.error('Error:', err.message);
        res.writeHead(500);
        res.end(JSON.stringify({ error: 'Something went wrong. Please try again.' }));
      }
    });
    return;
  }

  // 404
  Object.entries(corsHeaders).forEach(([k, v]) => res.setHeader(k, v));
  res.writeHead(404);
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, () => {
  console.log(`Sterfabriek callback API running on port ${PORT}`);
  console.log(`Email will be sent to: ${TO_EMAIL}`);
  console.log(`CORS origins: ${ALLOWED_ORIGINS.join(', ')}`);
});
