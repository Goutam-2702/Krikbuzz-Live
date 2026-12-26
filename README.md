# Krikbuzz Live

**Krikbuzz Live** is an always-live cricket match centre I built to handle real-time ball-by-ball streaming, over outcome predictions, moderated fan chat, and grounded AI match insights.

The goal was to build something that feels like a real cricket broadcast product rather than a generic dashboard: scores update over raw WebSockets within a second, reconnecting fans catch up on missed deliveries without gaps or duplicates, and every AI answer is anchored to verified PostgreSQL match records.

## What's Inside

- **Live Match Centre (`/matches/demo`):** Sub-second WebSocket scoreboard with current striker/non-striker, bowler, over chips, and a ball-by-ball commentary feed.
- **Autonomous Match Simulator:** Drives the `demo` T20 fixture continuously (~2.5s per delivery), handles legal and illegal deliveries (wides, no-balls, byes, leg-byes), transitions innings at 20 overs or 10 wickets, and loops cycles without resetting the global ball sequence (`seq`).
- **Race-Free Reconnection Replay (`/ws?matchId=:id&since=:seq`):** Subscribes to live events first, buffers incoming deliveries while paginating historical balls in bounded 200-row batches from PostgreSQL, deduplicates, and recovers any sequence gaps before switching to live streaming.
- **Over Predictions & Live Leaderboard:** Fans predict run buckets (`0-5`, `6-10`, `11+`) before an over starts. Predictions lock under the same PostgreSQL `FOR UPDATE` match row lock used by delivery processing, and overs are scored idempotently (`10` exact, `3` adjacent, `0` wrong).
- **Moderated Fan Chat:** Match-room chat with a 5-messages-per-10-seconds rate limit (`HTTP 429`) and AI + deterministic abuse moderation (`HTTP 422`, never persisted or broadcast).
- **Grounded AI Features (Gemini / Groq + Deterministic Fallback):**
  - *Ball-by-ball commentary* generated asynchronously after each delivery commits so AI latency never slows down the live feed.
  - *Ask the Match* (`POST /api/matches/:id/ask`) classifies questions into predefined intents, queries PostgreSQL directly (no LLM-generated SQL), and refuses unsupported questions.
  - *Tactical Insights & Innings Summaries* computed from persisted deliveries.
- **Cricket Analytics & Player Stats:** Dedicated `/matches/[id]/analytics` (Manhattan chart, Worm chart, run-rate progression, wicket timeline, boundary/dot-ball breakdown) and `/matches/[id]/players` (batting & bowling cards).
- **Installable PWA, Wicket Alerts & Voice:** Service worker + `localStorage` caching for offline scorecards, browser wicket notifications, and Web Speech API voice input/output for Ask the Match.
- **Redis Multi-Instance Scaling:** Redis Pub/Sub event fan-out, Redis-backed rate limiting, and a distributed simulator leader lock.

## Tech Stack

- **Frontend (`apps/web`):** Next.js (App Router), React, TypeScript (strict), Tailwind CSS, Lucide React
- **Backend (`apps/api`):** Node.js, Express, TypeScript, raw `ws` WebSockets, Zod, JWT (`jsonwebtoken`), `bcryptjs`, `ioredis`
- **Database:** PostgreSQL 16 + Prisma ORM
- **Testing:** Vitest, Supertest, and a configurable WebSocket load-test runner (`tests/load/websocket-load-test.ts`)
- **Infrastructure:** Docker Compose, Railway (`Dockerfile.api`), Vercel (`apps/web`)

## Running Locally

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
```bash
cp .env.example .env
```
Fill in `DATABASE_URL` and `JWT_SECRET` (optional: `GEMINI_API_KEY` or `GROQ_API_KEY` for live LLM responses, `GOOGLE_CLIENT_ID` / `NEXT_PUBLIC_GOOGLE_CLIENT_ID` for Google Sign-In, `REDIS_URL` for Redis Pub/Sub).

### 3. Start PostgreSQL & Redis
```bash
docker compose up -d
```

### 4. Apply Migrations & Seed
```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

### 5. Start the App
```bash
npm run dev
```
- **Web App:** http://localhost:3000
- **Live Match Centre:** http://localhost:3000/matches/demo
- **API:** http://localhost:4000

## Verification & Load Testing

```bash
# Unit, integration, replay pagination, concurrency, and analytics tests
npm test

# Configurable WebSocket load test (50 / 100 / 500 clients)
npm run test:load

# TypeScript, ESLint, and production builds
npm run typecheck
npm run lint
npm run build
```

## Key API Endpoints

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Liveness check (`{ "status": "ok" }`) |
| `GET` | `/api/ready` | Public | Readiness check for PostgreSQL & Redis |
| `POST` | `/api/auth/signup` | Public | Register a `fan` account |
| `POST` | `/api/auth/login` | Public | Email/password login returning JWT |
| `POST` | `/api/auth/google` | Public | Google ID token login |
| `GET` | `/api/auth/me` | Bearer JWT | Authenticated user profile (`/me/stats` for prediction history) |
| `GET` | `/api/matches` | Public | List fixtures (including `demo`) |
| `GET` | `/api/matches/:id/scorecard` | Public | Live scorecard, crease batters, bowler, `latestSeq`, and recent balls |
| `GET` | `/api/matches/:id/balls?since=:seq` | Public | Persisted deliveries with `seq > since` in ascending order |
| `GET` | `/api/matches/:id/analytics` | Public | Manhattan, Worm, Run-rate progression, Wickets, and Boundary stats |
| `GET` | `/api/matches/:id/players` | Public | Batting & bowling cards from persisted deliveries |
| `GET` | `/api/matches/:id/history` | Public | Past cycles, innings, and AI summaries |
| `GET` | `/api/matches/:id/insights` | Public | Grounded tactical momentum & insights |
| `POST` | `/api/matches/:id/predictions` | Bearer JWT | Submit over run-bucket prediction (`0-5`, `6-10`, `11+`) |
| `GET` | `/api/matches/:id/leaderboard` | Public | Match prediction standings |
| `GET` / `POST` | `/api/matches/:id/chat` | Public / JWT | Read or post moderated fan chat (5 msg / 10s limit) |
| `POST` | `/api/matches/:id/ask` | Public | Grounded match Q&A |
| `POST` | `/api/matches/:id/simulate` | Admin JWT | Step a single delivery through the scoring engine |
| `GET` | `/api/admin/diagnostics` | Admin JWT | DB, Redis, active WS clients, simulator, and AI diagnostics |

### Ball Event Contract (`/api/matches/:id/balls?since=:seq` & `/ws`)
- `seq`: Monotonic integer unique per match (never resets across overs, innings, or demo cycles).
- `over`: Zero-based over index (`0` = first over, `8` = ninth over).
- `ball`: 1-based legal-ball position (`1`–`6`). Illegal deliveries (wides/no-balls) carry the next legal-ball position without incrementing `legalBalls`.
- `runs`: Runs off the bat; `extras`: wides/no-balls/byes/leg-byes; `totalRuns`: `runs + extras`.

## Further Reading

- [System Architecture](docs/ARCHITECTURE.md)
- [AI Usage & Grounding](docs/AI_USAGE.md)
- [Test Report](docs/TEST_REPORT.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
