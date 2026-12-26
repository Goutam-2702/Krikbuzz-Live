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

### Upcoming (Day 3+ — Not Implemented Yet)
- WebSockets / real-time broadcast streaming.
- Live AI commentary & "Ask the Match AI" assistant.
- Fan predictions & live leaderboard scoring.
- Moderated real-time fan chat.
