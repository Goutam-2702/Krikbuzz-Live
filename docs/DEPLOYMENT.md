# Krikbuzz Live — Production Deployment Guide

> **Deployment Status:** **PENDING EXTERNAL HOSTING** — All code, Dockerfiles (`Dockerfile.api`, `Dockerfile.web`), `railway.toml`, and migrations are ready, but public Railway (backend/PostgreSQL/Redis) and Vercel (frontend) URLs have not yet been provisioned.

## 1. Architecture & Hosting Requirements

Because Krikbuzz Live runs a **persistent raw WebSocket server (`/ws`)** and an **autonomous background match simulator**, the backend (`apps/api`) **must** be deployed on a persistent Node.js / Docker host (Railway), **not** a stateless serverless function platform.

- **Backend + PostgreSQL + Redis:** [Railway](https://railway.com/) using `railway.toml` + `Dockerfile.api`
- **Frontend (Next.js App Router):** [Vercel](https://vercel.com/) with Root Directory `apps/web`

---

## 2. Phase 1 — Google OAuth Setup (Optional)

Email/password signup & login work without Google credentials. To enable **Continue with Google**:

1. Open [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services** → **Credentials**.
2. Click **Create Credentials** → **OAuth client ID** → Application type: **Web application**.
3. Under **Authorized JavaScript origins**, add:
   - `http://localhost:3000`
   - `https://<YOUR-VERCEL-DOMAIN>`
4. Under **Authorized redirect URIs**, add:
   - `http://localhost:3000`
   - `https://<YOUR-VERCEL-DOMAIN>`
   *(Note: Krikbuzz Live uses Google Identity Services ID tokens via `POST /api/auth/google`, not a server-side OAuth redirect callback.)*
5. Copy the **Client ID** and set:
   - Backend (Railway): `GOOGLE_CLIENT_ID=<client-id>`
   - Frontend (Vercel): `NEXT_PUBLIC_GOOGLE_CLIENT_ID=<client-id>`

---

## 3. Phase 2 — AI Provider Setup (Gemini or Groq)

Without an API key, Krikbuzz Live runs its deterministic fallback commentary, grounded templates, and conservative moderation filter. To enable live LLM responses:

- **Google Gemini:** Get a key from [Google AI Studio](https://aistudio.google.com/) and set `GEMINI_API_KEY=<key>` (`GEMINI_MODEL=gemini-2.5-flash`).
- **Groq:** Get a key from [Groq Console](https://console.groq.com/) and set `GROQ_API_KEY=<key>` (`GROQ_MODEL=llama-3.1-8b-instant`).
- Keep `AI_PROVIDER=auto` (or set `gemini` / `groq`). **Never** expose AI keys via `NEXT_PUBLIC_*`.

---

## 4. Phase 3 — Railway Backend Deployment

1. Create a new project in [Railway](https://railway.com/) from `https://github.com/Goutam-2702/Krikbuzz-Live`.
2. Add **PostgreSQL** and **Redis** services in the same Railway project.
3. Railway will automatically detect `railway.toml` and build `Dockerfile.api` (which runs `prisma migrate deploy`, `prisma/seed.ts`, and `node apps/api/dist/server.js` on `0.0.0.0:$PORT`).
4. Set the backend environment variables in Railway:
   - `NODE_ENV=production`
   - `DATABASE_URL=${{Postgres.DATABASE_URL}}`
   - `REDIS_URL=${{Redis.REDIS_URL}}`
   - `JWT_SECRET=<32+ char random secret>`
   - `FRONTEND_ORIGIN=https://<YOUR-VERCEL-DOMAIN>,http://localhost:3000`
   - `AI_PROVIDER=auto`
   - `GEMINI_API_KEY=<optional>` / `GROQ_API_KEY=<optional>`
   - `GOOGLE_CLIENT_ID=<optional>`
   - `ADMIN_EMAIL=<optional>` / `ADMIN_PASSWORD=<optional>`
5. Verify `GET https://<YOUR-RAILWAY-DOMAIN>/api/health` returns `{"status":"ok"}`.

---

## 5. Phase 4 — Vercel Frontend Deployment

1. Import `https://github.com/Goutam-2702/Krikbuzz-Live` in [Vercel](https://vercel.com/).
2. Set **Root Directory** to `apps/web` and **Framework Preset** to `Next.js`.
3. Set environment variables in Vercel:
   - `NEXT_PUBLIC_API_URL=https://<YOUR-RAILWAY-DOMAIN>`
   - `NEXT_PUBLIC_WS_URL=wss://<YOUR-RAILWAY-DOMAIN>`
   - `NEXT_PUBLIC_GOOGLE_CLIENT_ID=<optional>`
4. Deploy (or redeploy after updating `NEXT_PUBLIC_*` variables, as Next.js embeds them at build time).

---

## 6. Phase 5 — Production Verification

```bash
# 1. Health check
curl https://<YOUR-RAILWAY-DOMAIN>/api/health

# 2. Scorecard & ball history
curl https://<YOUR-RAILWAY-DOMAIN>/api/matches/demo/scorecard
curl "https://<YOUR-RAILWAY-DOMAIN>/api/matches/demo/balls?since=0"
```

Open `https://<YOUR-VERCEL-DOMAIN>/matches/demo` in an incognito browser to verify WebSocket streaming, predictions, leaderboard, moderated chat, Ask the Match, and PWA offline caching.
