# Krikbuzz Live — Production Deployment Guide

## 1. Architecture & Hosting Requirements

Because Krikbuzz Live runs a **persistent raw WebSocket server (`/ws`)** and an **autonomous background match simulator**, the backend (`apps/api`) **must** be deployed on a persistent Node.js / Docker host (e.g., Railway, Render Web Service, Fly.io, DigitalOcean App Platform, or a VPS), **not** a stateless serverless function platform.

The frontend (`apps/web`) can be deployed on Vercel, Netlify, or as a Docker container (`Dockerfile.web`).

## 2. Included Production Artifacts

- `Dockerfile.api`: Builds `apps/api`, generates Prisma Client, runs `prisma migrate deploy` + `prisma/seed.ts`, and starts `node apps/api/dist/server.js`.
- `Dockerfile.web`: Builds the Next.js production bundle and serves `apps/web` on port `3000`.
- `docker-compose.yml`: Local/staging PostgreSQL 16 + Redis 7 services.

## 3. Required Environment Variables

### Backend (`apps/api`)
- `DATABASE_URL`: PostgreSQL connection string (e.g. `postgresql://user:pass@host:5432/krikbuzz_live?schema=public`)
- `REDIS_URL`: Redis connection string (required for multi-instance WebSocket Pub/Sub & distributed simulator leader lock)
- `JWT_SECRET`: Strong random secret (32+ chars)
- `API_PORT`: `4000`
- `FRONTEND_ORIGIN`: Comma-separated allowed origins (e.g. `https://krikbuzz-live.vercel.app,http://localhost:3000`)
- `AI_PROVIDER`: `auto` | `gemini` | `groq` | `fallback`
- `GEMINI_API_KEY` / `GROQ_API_KEY`: Optional AI provider credentials
- `ADMIN_EMAIL` / `ADMIN_PASSWORD`: Admin bootstrap credentials for `prisma/seed.ts`

### Frontend (`apps/web`)
- `NEXT_PUBLIC_API_URL`: Public HTTPS URL of the deployed backend (e.g. `https://api.krikbuzz-live.example.com`)

## 4. Deployment Steps

1. Provision a managed PostgreSQL 16 database and (optionally for multi-instance scaling) a Redis instance.
2. Deploy `Dockerfile.api` to a persistent container host with the backend environment variables above.
3. Verify `GET https://<backend-host>/api/health` returns `{"status":"ok"}` and `wss://<backend-host>/ws?matchId=demo&since=0` streams ball events.
4. Deploy `apps/web` (or `Dockerfile.web`) with `NEXT_PUBLIC_API_URL=https://<backend-host>`.
5. Verify in an incognito browser: `/`, `/signup`, `/login`, `/matches/demo`, predictions, leaderboard, chat, Ask the Match, offline PWA scorecard, and `/admin`.
