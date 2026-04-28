# Sterfabriek Callback API

Backend API that receives callback form submissions and sends email notifications.

## Quick Start (Deploy to Render.com - FREE)

### 1. Sign up for Resend (free email service)
- Go to https://resend.com
- Sign up with your email
- Verify your email
- Go to **API Keys** and create a new API key
- Copy the key (starts with `re_`)

### 2. Deploy to Render.com
- Go to https://render.com and sign up (free)
- Click **New +** → **Web Service**
- Choose **Deploy from GitHub repo** or **Deploy from existing image**
- If using GitHub: push this backend folder to a repo and connect it
- If manual: use the instructions below

**For manual deploy on Render:**
- Click **New +** → **Web Service**
- Choose **Deploy from existing image** is not available for free tier, so:
- Create a new GitHub repo, push this `sterfabriek-backend` folder to it
- Connect the repo on Render
- Set the **Start Command** to: `node src/index.js`
- Set **Environment Variables**:
  - `RESEND_API_KEY` = your Resend API key
  - `TO_EMAIL` = janelie@sterfabriek.co.za
  - `FROM_EMAIL` = onboarding@resend.dev (for testing) or your verified domain later
  - `ALLOWED_ORIGINS` = your Netlify domain (e.g., `https://your-site.netlify.app`)

### 3. Alternative: Deploy to Railway
- Go to https://railway.app
- New Project → Deploy from GitHub repo
- Add environment variables (same as above)
- Deploy

### 4. Update Frontend
Once your backend is live (e.g., `https://sterfabriek-api.onrender.com`),
update the frontend API URL constant in `src/App.tsx`:

```typescript
const API_URL = 'https://sterfabriek-api.onrender.com';
```

Then rebuild and redeploy the frontend.

## How It Works

```
User enters phone → Frontend POSTs to /api/callback → Backend validates → Resend sends email → Success
```

## Security Features

- **Honeypot field**: Hidden field that bots fill in but humans don't
- **Rate limiting**: Max 5 requests per IP per hour
- **Phone validation**: Minimum 7 digits, max 20 chars
- **CORS**: Only your Netlify domain can call the API
- **No email credentials in frontend**: API key stays on the server

## Testing

```bash
# Install dependencies
npm install

# Set your env vars
cp .env.example .env
# Edit .env with your Resend API key

# Start locally
npm run dev

# Test with curl
curl -X POST http://localhost:3000/api/callback \
  -H "Content-Type: application/json" \
  -d '{"phone":"+27 79 500 9445"}'
```

## Verifying Your Domain (Optional but Recommended)

Once everything works:
1. In Resend, go to **Domains** → **Add Domain**
2. Add `sterfabriek.co.za`
3. Follow DNS verification steps
4. Change `FROM_EMAIL` to `callbacks@sterfabriek.co.za`
5. Emails will then come from your own domain
