# Krikbuzz Live — Production Deployment Readiness Audit

**Audit Date:** 2026-12-26  
**Repository:** https://github.com/Goutam-2702/Krikbuzz-Live

## 1. Production Checklist

| Check | Status | Details & Fixes Applied |
| :--- | :--- | :--- |
| 1. Backend listens on `0.0.0.0` | FIXED & VERIFIED | Updated `apps/api/src/server.ts` from `app.listen(env.API_PORT)` to `app.listen(env.API_PORT, '0.0.0.0')`. |
| 2. Uses platform `PORT` variable | FIXED & VERIFIED | Updated `apps/api/src/config/env.ts` to read `process.env.PORT ?? process.env.API_PORT ?? '4000'`. |
| 3. Health endpoint `/api/health` | VERIFIED | Returns HTTP 200 `{"status":"ok"}`. Configured in `railway.toml` (`healthcheckPath = "/api/health"`). |
| 4. WebSocket over `WSS` | VERIFIED | `apps/web/lib/api.ts` converts `https://` -> `wss://` and now also supports explicit `NEXT_PUBLIC_WS_URL`. |
| 5. Production `DATABASE_URL` | VERIFIED | Prisma reads `env("DATABASE_URL")` exclusively; no hardcoded DB credentials. |
| 6. Configurable `REDIS_URL` | VERIFIED | `apps/api/src/services/realtimeBus.ts` reads `env.REDIS_URL`, with graceful fallback if unset. |
| 7. Single simulator leader | VERIFIED | `DemoMatchSimulator` uses a singleton guard per process + Redis distributed leader lock (`lock:simulator:demo`). |
| 8. Safe DB migrations | VERIFIED | `Dockerfile.api` runs `npx prisma migrate deploy` (never `migrate dev` or `reset`) + idempotent `prisma/seed.ts`. |
| 9. Production Frontend API URL | VERIFIED | `apps/web/lib/api.ts` reads `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL`. |
| 10. Restricted CORS | VERIFIED | `apps/api/src/app.ts` restricts origins to comma-separated `FRONTEND_ORIGIN` (`ALLOWED_ORIGINS`). |
| 11. Frontend HTTPS | READY | Vercel provides automatic HTTPS; PWA service worker and `WSS` require HTTPS in production. |
| 12. Secrets backend-only | VERIFIED | `JWT_SECRET`, `DATABASE_URL`, `REDIS_URL`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `GOOGLE_CLIENT_ID` are never exposed via `NEXT_PUBLIC_*`. |

## 2. External Account & Credential Status

- **Vercel CLI:** Authenticated (`kumargoutam2006-4941`). Ready to deploy `apps/web` once Railway backend URL is known (or can deploy preview immediately, then redeploy with `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_WS_URL`).
- **Railway:** Railway CLI not installed / not authenticated in this environment. Requires user action in Railway Dashboard to provision PostgreSQL, Redis, and the `Dockerfile.api` service.
- **Google OAuth:** Code complete (`POST /api/auth/google`, `AuthForm.tsx`). Requires `GOOGLE_CLIENT_ID` and `NEXT_PUBLIC_GOOGLE_CLIENT_ID` from Google Cloud Console.
- **AI Provider (Gemini / Groq):** Code complete (`aiProvider.ts`, `commentaryService.ts`, `askMatchService.ts`, `chatService.ts`, `inningsSummaryService.ts`). Currently using deterministic fallback; requires `GEMINI_API_KEY` or `GROQ_API_KEY` in Railway env vars for live LLM calls.
