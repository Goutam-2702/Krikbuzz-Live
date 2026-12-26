# Krikbuzz Live — Build Log

## Day 1: Foundation, Authentication & Editorial UI

### Implemented (Day 1)
- **Monorepo & Infrastructure:** Configured `npm` workspaces (`apps/web`, `apps/api`), `docker-compose.yml` for PostgreSQL 16, `.env.example`, and `.gitignore`.
- **Database & Prisma:** Defined `User` and `Match` models with `Role` (`FAN`, `ADMIN`) and `MatchStatus` enums; added initial migration and idempotent `prisma/seed.ts`.
- **Backend API (`apps/api`):** Implemented `/api/health`, `/api/auth/*`, `/api/matches`, Zod validation, centralised error handling, `helmet`, and CORS.
- **Frontend (`apps/web`):** Implemented editorial cricket UI (`#F5F5EF`, `#176B45`, `#17241D`, `#E5A33B`, `#E5484D`) with Homepage, Login, Signup, Match Centre, Leaderboard, and About pages.
- **Testing:** Added Vitest + Supertest API integration and unit tests.

---

## Day 2: Cricket Scoring Engine, Persistent Ball-by-Ball Storage & Always-Live Simulator

### Implemented Today (Day 2)
- **Database Schema & Migration:**
  - Extended `Match` with `currentCycle` and relations to `Innings` and `Ball`.
  - Added `Innings` model with unique constraint `(matchId, cycle, inningsNumber)` and persistent `runs`, `wickets`, `legalBalls`, `striker`, `nonStriker`, `currentBowler`, and `status`.
  - Added `Ball` model with unique constraint `(matchId, seq)`, indexed `(matchId, seq)` and `(inningsId, seq)`, `extrasType`, `wicketType`, `dismissedBatter`, and post-ball score snapshot fields.
- **Pure Cricket Scoring Engine (`apps/api/src/services/scoringEngine.ts`):**
  - Implemented `calculateDelivery`, `calculateOvers`, `calculateBallPosition`, `calculateRunRate`, `isInningsComplete`, `calculateInningsScore`, and `rotateStrike`.
  - Enforced cricket rules: wides/no-balls do not increment `legalBalls`, byes/leg-byes count as legal balls, no-ball + bat runs combine into `totalRuns`, overs format via integer `legalBalls`, and zero-ball run rate returns `0`.
- **Transactional Persistence & Simulator (`matchScoringService.ts`, `simulatorService.ts`, `deliveryGenerator.ts`):**
  - Implemented `processDelivery`, `completeInnings`, `startNextInnings`, `getBallsSince`, and `getScorecard` using `prisma.$transaction` with `FOR UPDATE` row locking on `matches`.
  - Implemented `DemoMatchSimulator` with single-loop guard, non-overlapping sequential `setTimeout` (~2.5s), injectable RNG, graceful shutdown, and endless demo cycle transitions without resetting `seq`.
- **API Endpoints (`apps/api/src/routes/matchRoutes.ts`):**
  - `GET /api/matches/:id/balls?since=:seq` (cursor-based persistent delivery log).
  - `GET /api/matches/:id/scorecard` (persistent match scorecard, crease batters, bowler, current over).
  - `POST /api/matches/:id/simulate` (admin-only controlled simulation step returning `401`/`403` for unauthorized/FAN requests).
- **Live Scoreboard Frontend (`apps/web`):**
  - Added `useLiveMatch` hook with cursor-based REST polling (`?since=lastSeq`), `seq` deduplication, and clean unmount cleanup.
  - Built `/matches/demo` (`LiveScoreboard`) displaying live score, overs, run rate, striker/non-striker, bowler, current over chips, and highlighted ball-by-ball timeline.
- **Testing & Verification:**
  - Added `tests/scoringEngine.test.ts` (10 unit tests), `tests/simulator.unit.test.ts` (4 unit tests), and `tests/day2.api.test.ts` (4 PostgreSQL integration tests).
  - Verified all 5 Vitest suites (37/37 tests passing), `npm run typecheck`, `npm run lint`, and `npm run build`.
  - Applied Prisma migrations `20261221000000_init` and `20261226134721_day2_innings_and_balls`, seeded PostgreSQL, and verified live simulator persistence across server restarts.

---

## Round 2: Real-Time WebSockets, Predictions, Moderated Chat, Grounded AI, Redis & PWA

### Implemented & Verified
- **Database Migration (`20261226135045_round2_realtime_predictions_chat_ai`):** Added `Prediction`, `ChatMessage`, `Commentary`, and `InningsSummary` models with unique/query indexes.
- **M3 WebSockets & Replay:** Implemented raw `ws` server at `/ws?matchId=:id&since=:seq` with match-room isolation, race-free replay buffering, and gap recovery. Verified 50-client fan-out (`p50=123ms`, `p95=460ms`, `max=461ms`, `0` duplicates/gaps).
- **M4 Predictions & Leaderboard:** Added `POST /api/matches/:id/predictions`, `GET /api/matches/:id/predictions`, `GET /api/matches/:id/leaderboard`, over-lock enforcement, and idempotent `10 / 3 / 0` scoring.
- **M5 Fan Chat & Moderation:** Added `GET/POST /api/matches/:id/chat` with 5-msg/10s rate limit (`429`) and AI + deterministic moderation (`422` on abuse).
- **M6 & G2 AI Features:** Added Gemini/Groq + deterministic fallback provider, async ball commentary, grounded `POST /api/matches/:id/ask`, and async `InningsSummary`.
- **G1 Redis Scaling:** Added `redis:7-alpine` to `docker-compose.yml`, Redis Pub/Sub event bus, and distributed simulator leader lock.
- **M7 Frontend, PWA, Notifications & Voice:** Upgraded `/matches/demo`, added `/profile` and `/admin`, PWA manifest + service worker offline scorecard cache, wicket notifications, and voice Ask the Match.
- **Testing & Build:** 7/7 Vitest suites (46/46 tests) passing, 50-client load test passing, `typecheck`, `lint`, and `build` passing.
