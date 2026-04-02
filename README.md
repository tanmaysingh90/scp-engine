# SCP Content Engine

AI-powered X/Twitter content drafting tool — made exclusively for Singh Capital Partners.

## Features

- **Multi-profile** — manage content for multiple people from one dashboard
- **AI idea generation** — produces weekly content ideas across 6 pillars
- **Tweet editor** — per-tweet editing with live character counts (280 limit)
- **Influencer inspiration** — add X accounts whose style the AI channels
- **Keyword steering** — guide the AI toward specific topics each week
- **Duplicate prevention** — saved history is fed back so the AI never repeats itself
- **Cloud persistence** — all data stored via Vercel KV, survives across sessions/devices
- **Export** — download as Word (.docx), Markdown, or copy to clipboard

## Deploy to Vercel

### 1. Push to GitHub

```bash
git init && git add . && git commit -m "init"
# Push to your GitHub repo
```

### 2. Create Vercel KV Store

1. Go to [Vercel Dashboard](https://vercel.com/dashboard)
2. Create or select your project
3. Go to **Storage** tab → **Create Database** → **KV (Redis)**
4. Link it to your project — env vars are auto-injected

### 3. Set Environment Variables

In **Vercel → Project Settings → Environment Variables**, add:

| Variable | Value |
|----------|-------|
| `OPENAI_API_KEY` | Your OpenAI key |
| `ANTHROPIC_API_KEY` | Your Anthropic key (optional) |
| `APP_SECRET` | Random string (`openssl rand -hex 16`) |
| `NEXT_PUBLIC_APP_SECRET` | Same value as APP_SECRET |

KV variables (`KV_REST_API_URL`, `KV_REST_API_TOKEN`) are auto-injected by Vercel when you link the KV store.

### 4. Deploy

Vercel auto-deploys on push. Done.

## Local Development

```bash
npm install
cp .env.example .env.local
# Fill in API keys in .env.local

# To get KV working locally:
npx vercel link        # link to your Vercel project
npx vercel env pull .env.local  # pulls KV credentials

npm run dev
```

Open `http://localhost:3000`.

Without Vercel KV configured, the app falls back to in-memory storage (data won't persist across server restarts, but works for testing).

## Architecture

```
app/
  page.jsx                → renders ContentEngine
  layout.jsx              → root HTML, metadata
  api/generate/route.js   → AI proxy (reads keys from env)
  api/storage/route.js    → Cloud storage CRUD (Vercel KV + fallback)
components/
  ContentEngine.jsx       → full client UI
public/
  logo.png                → SCP logo
```

- **Profiles & history** → Vercel KV (cloud, per-profile)
- **UI preferences** → localStorage (provider, model, active profile)
- **API keys** → server-side only, never touch the client
