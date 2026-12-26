# Krikbuzz Live

[![CI](https://github.com/Goutam-2702/Krikbuzz-Live/actions/workflows/ci.yml/badge.svg)](https://github.com/Goutam-2702/Krikbuzz-Live/actions/workflows/ci.yml)

**Krikbuzz Live** is an always-live cricket match centre with real-time WebSockets, persistent cricket scoring, AI commentary, predictions, fan chat, and grounded match analytics.

## Technology Stack

- **Frontend (`apps/web`):** Next.js (App Router), React, TypeScript (strict), Tailwind CSS, Lucide React
- **Backend (`apps/api`):** Node.js, Express.js, TypeScript, Zod, JWT (`jsonwebtoken`), `bcryptjs`, Helmet, CORS
- **Database:** PostgreSQL 16, Prisma ORM
- **Testing:** Vitest, Supertest
- **Infrastructure:** Docker Compose, npm workspaces

## Day 1 & Day 2 Completed Features

### Day 1
- Monorepo architecture (`apps/web`, `apps/api`, `prisma/`, `docs/`, `tests/`)
- PostgreSQL + Prisma schema, migrations, and idempotent seeding (`demo` match + optional admin bootstrap)
- JWT authentication (`signup`, `login`, `me`) with `FAN` and `ADMIN` role separation
- Match listing (`GET /api/matches`) and admin-only fixture creation (`POST /api/matches`)

### Day 2
- **Persistent Cricket Data Models:** `Innings` and `Ball` models in PostgreSQL with unique constraints on `(matchId, cycle, inningsNumber)` and `(matchId, seq)`.
- **Pure Cricket Scoring Engine (`apps/api/src/services/scoringEngine.ts`):** Handles dots, singles, doubles, triples, fours, sixes, wides, no-balls (including no-ball + bat runs), byes, leg-byes, wickets, cricket overs conversion (`legalBalls` integer -> `"8.4"`), run rate calculation, strike rotation, and innings completion (20 overs or 10 wickets).
- **Transactional Persistence (`apps/api/src/services/matchScoringService.ts`):** Atomic `prisma.$transaction` with row-level `FOR UPDATE` locking on the match row so ball insertion and innings totals never drift.
- **Always-Live Demo Simulator (`apps/api/src/services/simulatorService.ts`):** Starts automatically with the backend, generates realistic T20 deliveries every ~2.5s using non-overlapping sequential `setTimeout` scheduling, transitions innings automatically, cycles indefinitely (`currentCycle` increments after Innings 2), and resumes from persisted PostgreSQL state on restart without resetting sequence numbers.
- **Live Scoreboard UI (`/matches/demo`):** Editorial broadcast scoreboard with `useLiveMatch` cursor-based REST polling (`?since=lastSeq`), event deduplication by `seq`, current over chips, and highlighted ball-by-ball commentary log.

### Round 2 (M3–M7, G1–G2, PWA & Bonus Features)
- **M3 Real-Time WebSockets (`/ws?matchId=:id&since=:seq`):** Raw `ws` WebSocket server with match-room isolation, race-free reconnection replay (`since` cursor + live buffer + gap recovery), and 50-client `< 1s` fan-out verified (`max 461ms`).
- **M4 Predictions & Live Leaderboard:** Over outcome buckets (`0-5`, `6-10`, `11+`), server-side over-locking when the first ball of an over is bowled, idempotent `10 / 3 / 0` scoring, and live leaderboard updates.
- **M5 Moderated Fan Chat:** Persistent match chat (`POST /api/matches/:id/chat`) with AI + conservative deterministic moderation (`HTTP 422` on abuse, never stored/broadcast) and 5-messages-per-10-seconds rate limiting (`HTTP 429`).
- **M6 & G2 AI Features:** Provider-independent Gemini/Groq abstraction with deterministic fallbacks for async ball-by-ball commentary, PostgreSQL-grounded Ask the Match (`POST /api/matches/:id/ask`), and async AI innings summaries.
- **G1 Redis Multi-Instance Scaling:** Redis Pub/Sub cross-instance broadcasting and distributed simulator leader lock (`docker-compose.yml` includes `redis:7-alpine`).
- **M7 Frontend, PWA, Wicket Alerts & Voice:** Full Match Centre at `/matches/demo`, `/matches/[id]/analytics` (Manhattan, Worm, Run-rate, Wicket timeline, Boundaries), `/matches/[id]/players` (batting & bowling cards), `/matches/[id]/history`, `/profile`, `/admin` (with system diagnostics), `/leaderboard`, installable PWA (`manifest.webmanifest` + `sw.js` offline scorecard cache), browser wicket notifications, and Web Speech API voice input/output.

## How the Cricket Scoring Engine & Simulator Work

1. **Pure Scoring (`scoringEngine.ts`):**
   - `totalRuns = runs + extras`, where `runs` is batter runs off the bat and `extras` is additional runs (wides, no-balls, byes, leg-byes).
   - `isLegal` controls legal-ball counting: wides and no-balls do **not** increment `legalBalls`; byes, leg-byes, and legal deliveries increment `legalBalls` by `1`.
   - Overs are stored as integer `legalBalls` and formatted via `Math.floor(legalBalls / 6)` and `legalBalls % 6` (never decimal arithmetic).
   - Run rate is `(runs / legalBalls) * 6` (returns `0` when `legalBalls === 0`).
2. **Always-Live Demo Simulator (`simulatorService.ts`):**
   - Runs a single guarded loop per backend process (`matchId = 'demo'`, ~2500ms interval).
   - Uses an awaited sequential `setTimeout` loop so slow DB calls never overlap ticks.
   - When an innings reaches 20 overs (`120` legal balls) or `10` wickets, it marks the innings `COMPLETED` and starts Innings 2 with swapped teams. When Innings 2 finishes, it increments `currentCycle` on `Match` and starts a fresh Innings 1—never resetting `Ball.seq`.

## Local Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
```bash
cp .env.example .env
```

### 3. Start PostgreSQL
```bash
docker compose up -d
```

### 4. Generate Prisma Client, Run Migrations, and Seed
```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

### 5. Run Development Servers
```bash
npm run dev
```
- Frontend: `http://localhost:3000`
- Live Demo Scoreboard: `http://localhost:3000/matches/demo`
- Backend API: `http://localhost:4000`

### Inspecting Live Scorecard Data
```bash
# Live scorecard summary
curl http://localhost:4000/api/matches/demo/scorecard

# Ball-by-ball cursor polling (replace 0 with last seen seq)
curl "http://localhost:4000/api/matches/demo/balls?since=0"
```

## Testing & Verification

```bash
# Run all unit & integration tests (Vitest + Supertest)
npm run test

# TypeScript checks
npm run typecheck

# Frontend ESLint
npm run lint

# Production build (API + Web)
npm run build
```

## API Reference

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | Registers a `FAN` user and returns `{ token, user }` |
| `POST` | `/api/auth/login` | Public | Authenticates user and returns `{ token, user }` |
| `GET` | `/api/auth/me` | Bearer JWT | Returns the authenticated user's profile |
| `GET` | `/api/matches` | Public | Lists available fixtures (including `demo`) |
| `GET` | `/api/matches/:id` | Public | Fetches a single fixture by ID |
| `GET` | `/api/matches/:id/scorecard` | Public | Returns live/persisted scorecard, crease batters, bowler, and current over |
| `GET` | `/api/matches/:id/balls?since=:seq` | Public | Returns persisted deliveries with `seq > since` in ascending order |
| `GET` | `/api/matches/:id/analytics` | Public | Returns Manhattan, Worm, Run-rate progression, Wickets, and Boundary stats |
| `GET` | `/api/matches/:id/players` | Public | Returns batting & bowling performance cards from persisted balls |
| `GET` | `/api/matches/:id/history` | Public | Returns past cycles, innings, and AI innings summaries |
| `GET` | `/api/matches/:id/insights` | Public | Returns grounded tactical momentum & insights |
| `GET` | `/api/ready` | Public | Readiness check for PostgreSQL & Redis |
| `GET` | `/api/admin/diagnostics` | Admin JWT | Returns DB, Redis, WS client count, simulator, and AI provider diagnostics |
| `POST` | `/api/matches` | Admin JWT | Creates a new fixture (`403` for `FAN`) |
| `POST` | `/api/matches/:id/simulate` | Admin JWT | Executes one controlled simulation step (`401` unauthenticated, `403` for `FAN`) |

### `GET /api/matches/:id/balls?since=:seq` Response Contract

```json
{
  "balls": [
    {
      "seq": 101,
      "innings": 1,
      "cycle": 1,
      "over": 8,
      "ball": 4,
      "batter": "Player A",
      "bowler": "Player B",
      "runs": 4,
      "extras": 0,
      "extrasType": null,
      "totalRuns": 4,
      "isLegal": true,
      "wicket": false,
      "wicketType": null,
      "dismissedBatter": null,
      "createdAt": "2026-12-22T17:00:00.000Z",
      "score": {
        "runs": 76,
        "wickets": 2,
        "overs": "8.4",
        "runRate": 9.12
      }
    }
  ]
}
```

- `seq`: Monotonically increasing delivery sequence number unique within a match (never resets across overs, innings, or demo cycles).
- `over`: Zero-based completed over index (`0` = first over, `8` = ninth over).
- `ball`: 1-based legal-ball position within the over (`1`–`6`). For illegal deliveries (wides/no-balls), `ball` indicates the next legal-ball position, so a wide followed by a legal ball share the same `ball` value with distinct `seq` values.
- `runs`: Batter runs scored off the bat.
- `extras`: Additional runs conceded (wides, no-balls, byes, leg-byes).
- `totalRuns`: `runs + extras` added to the batting team's total.
- `isLegal`: Controls whether the delivery increments `legalBalls` (`true` for dots, bat runs, byes, leg-byes, legal wickets; `false` for wides and no-balls).

## Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [AI Usage & Grounding](docs/AI_USAGE.md)
- [Test Report](docs/TEST_REPORT.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
